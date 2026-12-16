import {
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ElementRef,
  type FormEvent,
} from "react";
import { ReactSdkContext } from "@webstudio-is/react-sdk/runtime";
import { CanvasCheck } from "../form/canvas-check";
import {
  FormRootContext,
  usePartRegistry,
  type FormFieldConfig,
  type FormPart,
  type FormRoot,
} from "../form/context";
import { useMergedRef } from "../form/merge-ref";
import { navigateTo } from "../form/navigate";
import {
  getStepProblems,
  useFormSteps,
  type BodyPhase,
  type StepFlow,
} from "../form/steps";
import {
  isBuilderRender,
  postWithShareCode,
  stateForAnswer,
  type AnswerStates,
} from "../form/submit";
import { readPageShareCode } from "../share-code/share-code";
import { useShareCodeCarrier } from "../share-code/use-share-code-carrier";
import { isRequiredField } from "../signup/forms-data";
import { buildJoinBody } from "./body";
import { resolveJoinForm, type JoinFormResolution } from "./forms-data";
import {
  memberSignupsPath,
  reservedFieldNames,
  type JoinFormState,
} from "./states";

/**
 * The text `onStateChange` passes with each state, for a text element the
 * designer binds. Generic on purpose: the platform's own words never reach
 * the visitor.
 */
const stateMessages: Record<JoinFormState, string> = {
  initial: "",
  submitting: "",
  "confirm-email": "Check your email to confirm.",
  "invite-only": "This organization takes new members by invitation only.",
  error: "Something went wrong. Please try again.",
  unavailable: "This form is not available right now.",
};

const invalidFieldMessage = "Please check the form and try again.";

/** The Password Field's Message after the platform refuses a password. */
const passwordRulesMessage =
  "Use at least 8 characters, including an uppercase letter, a lowercase letter, a number and a symbol.";

/** The Field Message text for a field the platform refused. */
const fieldErrorMessage = (field: FormFieldConfig | undefined) => {
  if (field?.type === "email") {
    return "Enter a valid email address.";
  }
  if (field?.type === "phone" || field?.type === "tel") {
    return "Enter a valid phone number.";
  }
  return "Please check this field.";
};

// An outcome this build does not know lands in Check your email, the
// family's success state.
const answerStates: AnswerStates<JoinFormState> = {
  outcomes: { check_email: "confirm-email" },
  success: "confirm-email",
  errors: { invite_only: "invite-only" },
  error: "error",
};

/** The states in which the template shows the form's content, and its parts. */
const formContentStates: ReadonlySet<string> = new Set([
  "initial",
  "submitting",
  "error",
]);

const honeypotStyle: CSSProperties = {
  position: "absolute",
  width: "1px",
  height: "1px",
  margin: "-1px",
  padding: 0,
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  whiteSpace: "nowrap",
  border: 0,
};

/** Whether the visitor can see an element: it has a box on the page. */
const isRendered = (element: Element | null | undefined) =>
  element !== null &&
  element !== undefined &&
  element.getClientRects().length > 0;

/**
 * Whether the Join Form lacks a part it never posts without: an input for a
 * required field (Email, Password, a required form field), or a Terms line
 * the visitor can see. `accept_terms` stands for the line the visitor saw.
 *
 * `termsSeen`: a two-step form's finish, whose start passed this check with
 * the Terms line rendered on step 1, now hidden with it.
 */
export const lacksLockedPart = (
  fields: readonly FormFieldConfig[],
  parts: readonly FormPart[],
  { termsSeen = false }: { termsSeen?: boolean } = {}
) => {
  const collected = new Set<string>();
  const terms: FormPart[] = [];
  for (const part of parts) {
    if (
      part.kind === "input" &&
      part.name !== undefined &&
      part.read !== undefined
    ) {
      collected.add(part.name);
    }
    if (part.kind === "terms") {
      terms.push(part);
    }
  }
  if (
    fields.some(
      (field) => isRequiredField(field) && collected.has(field.name) === false
    )
  ) {
    return true;
  }
  if (termsSeen) {
    return false;
  }
  return terms.some((part) => isRendered(part.element?.())) === false;
};

/** What the canvas check reports for a Join Form. */
const getProblems = ({
  resolution,
  parts,
  nesting,
  state,
  twoStep,
  stepsAllowed,
}: {
  resolution: JoinFormResolution;
  parts: readonly FormPart[];
  nesting: undefined | "root" | "form";
  state: string;
  twoStep: boolean;
  stepsAllowed: boolean;
}) => {
  const problems: string[] = [];
  if (twoStep && stepsAllowed === false) {
    problems.push("Two steps need a form made for this site.");
  }
  if (nesting === "root") {
    problems.push(
      "It sits inside another OrganizeOS form. Forms cannot nest: move it out."
    );
  }
  if (nesting === "form") {
    problems.push("It sits inside a Form. Forms cannot nest: move it out.");
  }
  if (resolution.unavailable === "none") {
    problems.push(
      "No form is picked. Pick a membership form, or the live site shows the Unavailable state."
    );
  }
  if (resolution.unavailable === "data") {
    problems.push(
      "Its Forms data is missing or did not load, so its form cannot be found and the live site shows the Unavailable state."
    );
  }
  if (resolution.unavailable === "record") {
    problems.push(
      "Its form is not available: unpublished, deleted, or not offered to websites. Pick another membership form."
    );
  }
  if (resolution.unavailable === "kind") {
    problems.push(
      "Its form is not a membership form, which a Join Form cannot submit. Pick a membership form."
    );
  }
  const { fields, formFields } = resolution;
  // The template hides the form's content in the other states, which
  // unmounts its parts: a check then would report parts that are only hidden.
  if (
    fields === undefined ||
    formFields === undefined ||
    formContentStates.has(state) === false
  ) {
    return problems;
  }
  const fieldNames: string[] = [];
  let hasSubmit = false;
  let hasTerms = false;
  let hasPassword = false;
  for (const part of parts) {
    if (part.kind === "field" && part.name !== undefined) {
      fieldNames.push(part.name);
    }
    if (part.kind === "submit") {
      hasSubmit = true;
    }
    if (part.kind === "terms") {
      hasTerms = true;
    }
    if (part.kind === "password") {
      hasPassword = true;
    }
  }
  const present = new Set(fieldNames);
  if (present.has("email") === false) {
    problems.push("Add a Field for email: the form requires it.");
  }
  if (hasPassword === false) {
    problems.push("Add a Password Field: the form requires it.");
  }
  if (hasTerms === false) {
    problems.push("Add the Terms line: a Join Form never posts without it.");
  }
  if (hasSubmit === false) {
    problems.push("Add a Submit Button.");
  }
  if (twoStep) {
    problems.push(...getStepProblems(parts));
    if (parts.some((part) => part.kind === "terms" && part.step === 2)) {
      problems.push("The Terms line must be on step 1.");
    }
    if (parts.some((part) => part.kind === "password" && part.step !== 2)) {
      problems.push("The Password Field must be on step 2.");
    }
  }
  for (const name of new Set(fieldNames)) {
    if (name === "") {
      problems.push("A Field has no form field. Set one in its settings.");
    } else if (name === "website" || name === "password") {
      problems.push(
        `A Field is set to "${name}", which a Join Form never sends.`
      );
    }
  }
  // A site form's live definition follows the site's publish (builder forms
  // spec D6): a Field added or removed since is the normal state until the
  // next publish. Its required fields are the panel's to name.
  if (resolution.site) {
    return problems;
  }
  for (const field of formFields) {
    if (isRequiredField(field) && present.has(field.name) === false) {
      problems.push(
        `Add a Field for "${field.label}" (${field.name}): the form requires it.`
      );
    }
  }
  const known = new Set(fields.map((field) => field.name));
  for (const name of new Set(fieldNames)) {
    if (name !== "" && reservedFieldNames.has(name) === false) {
      if (known.has(name) === false) {
        problems.push(
          `A Field is set to "${name}", which its form does not have.`
        );
      }
    }
  }
  return problems;
};

type JoinFormProps = Omit<ComponentProps<"form">, "action" | "onSubmit"> & {
  /** The membership form's id, from the Forms data. */
  record?: string;
  /** The builder-only mark of a site form's block, its form's kind. */
  siteForm?: string;
  /** The `GET /v1/forms` body, `{ data: Form[] }`: the project's Forms preset. */
  data?: unknown;
  /** Reveals a state on the canvas; bound to the template's `formState` variable. */
  state?: JoinFormState;
  /**
   * The step a two-step form shows on the canvas, bound to the `formStep`
   * variable. A published page always begins on step 1.
   */
  step?: unknown;
  /** Called with each new state and a generic message for it. */
  onStateChange?: (state: JoinFormState, message: string) => void;
  /** After Check your email: show the state, or go to `actionPage`. */
  action?: "state" | "page";
  actionPage?: string;
};

/**
 * Join Form: the root of the member signup block. Renders the `<form>`, finds
 * its membership form in `data` by `record`, and on a published site posts
 * the email, the password and the form's own fields to the platform's member
 * signups endpoint on the page's own origin, with `accept_terms` for the
 * Terms line the visitor saw. On the canvas it checks its parts and draws a
 * warning on itself; the canvas and the preview never post.
 */
export const JoinForm = forwardRef<ElementRef<"form">, JoinFormProps>(
  (
    {
      record,
      data,
      state = "initial",
      // the shown step, never an attribute
      step: stepProp,
      onStateChange,
      action = "state",
      actionPage,
      // builder-only: marks a site form's block for the publish step, and
      // never reaches the DOM (builder forms spec 7.4)
      siteForm: _siteForm,
      children,
      ...props
    },
    forwardedRef
  ) => {
    const { renderer } = useContext(ReactSdkContext);
    const parentRoot = useContext(FormRootContext);
    const resolution = useMemo(
      () => resolveJoinForm(record, data),
      [record, data]
    );
    const { parts, register } = usePartRegistry();
    const formRef = useRef<HTMLFormElement | null>(null);
    const ref = useMergedRef(forwardedRef, formRef);
    // a link the designer put inside the form carries the visit's share code
    useShareCodeCarrier({ rootRef: formRef, renderer });
    const honeypotRef = useRef<HTMLInputElement>(null);
    const steps = useFormSteps({ renderer, parts, step: stepProp, formRef });
    const shownStep = steps.current;
    // Two steps take a site form: never a CRM form.
    const stepsAllowed = resolution.site && resolution.formId !== undefined;

    const [current, setCurrent] = useState<string>(state);
    const [stateProp, setStateProp] = useState(state);
    if (state !== stateProp) {
      setStateProp(state);
      setCurrent(state);
    }
    const [fieldErrors, setFieldErrors] = useState<ReadonlyMap<string, string>>(
      () => new Map()
    );

    const onStateChangeRef = useRef(onStateChange);
    useLayoutEffect(() => {
      onStateChangeRef.current = onStateChange;
    });
    const report = useCallback((next: JoinFormState, message: string) => {
      setCurrent(next);
      onStateChangeRef.current?.(next, message);
    }, []);

    // A published site shows its Unavailable state; the canvas warns instead.
    const unavailable =
      resolution.unavailable !== undefined ||
      (steps.twoStep && stepsAllowed === false);
    useEffect(() => {
      if (renderer === undefined && unavailable) {
        report("unavailable", stateMessages.unavailable);
      }
    }, [renderer, unavailable, report]);

    const stepFlow: StepFlow<JoinFormState> = {
      path: memberSignupsPath,
      prepare: (phase: BodyPhase, { termsSeen }) => {
        const { formId, fields, formFields } = resolution;
        if (
          resolution.unavailable !== undefined ||
          stepsAllowed === false ||
          formId === undefined ||
          fields === undefined ||
          formFields === undefined ||
          lacksLockedPart(fields, parts, { termsSeen })
        ) {
          report("unavailable", stateMessages.unavailable);
          return;
        }
        return buildJoinBody({
          formId,
          formFields,
          parts,
          pagePath: window.location.pathname,
          honeypot: honeypotRef.current?.value ?? "",
          // read at submit, never while rendering
          shareCode: readPageShareCode(),
          phase,
        });
      },
      answerStates,
      messages: stateMessages,
      initial: "initial",
      submitting: "submitting",
      invalidFieldMessage,
      fieldMessage: (name) =>
        fieldErrorMessage(
          resolution.fields?.find((item) => item.name === name)
        ),
      passwordMessage: passwordRulesMessage,
      report,
      setFieldErrors,
      finished: (next) => {
        if (
          next === "confirm-email" &&
          action === "page" &&
          typeof actionPage === "string" &&
          actionPage !== ""
        ) {
          navigateTo(actionPage);
        }
      },
    };

    const submitting = useRef(false);
    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (steps.twoStep) {
        steps.submit(stepFlow);
        return;
      }
      // the builder's canvas and preview never post
      if (isBuilderRender(renderer) || submitting.current) {
        return;
      }
      const { formId, fields, formFields } = resolution;
      if (
        resolution.unavailable !== undefined ||
        formId === undefined ||
        fields === undefined ||
        formFields === undefined ||
        lacksLockedPart(fields, parts)
      ) {
        report("unavailable", stateMessages.unavailable);
        return;
      }
      const body = buildJoinBody({
        formId,
        formFields,
        parts,
        pagePath: window.location.pathname,
        honeypot: honeypotRef.current?.value ?? "",
        // read at submit, never while rendering
        shareCode: readPageShareCode(),
      });
      submitting.current = true;
      setFieldErrors(new Map());
      report("submitting", stateMessages.submitting);
      void postWithShareCode({ renderer, path: memberSignupsPath, body }).then(
        (answer) => {
          submitting.current = false;
          if (answer === undefined) {
            return;
          }
          const { state: next, field } = stateForAnswer(answer, answerStates);
          let message = stateMessages[next];
          if ("error" in answer && answer.error === "invalid_password") {
            setFieldErrors(new Map([["password", passwordRulesMessage]]));
            message = invalidFieldMessage;
          } else if (field !== undefined) {
            const config = fields.find((item) => item.name === field);
            setFieldErrors(new Map([[field, fieldErrorMessage(config)]]));
            message = invalidFieldMessage;
          }
          report(next, message);
          if (
            next === "confirm-email" &&
            action === "page" &&
            typeof actionPage === "string" &&
            actionPage !== ""
          ) {
            navigateTo(actionPage);
          }
        }
      );
    };

    // Canvas check: a form inside another form is invalid HTML and cannot
    // submit. Moving an instance on the canvas remounts it, so checking on
    // mount is enough.
    const [insideForm, setInsideForm] = useState(false);
    useLayoutEffect(() => {
      if (renderer === "canvas") {
        setInsideForm(Boolean(formRef.current?.parentElement?.closest("form")));
      }
    }, [renderer]);
    let nesting: undefined | "root" | "form";
    if (parentRoot !== undefined) {
      nesting = "root";
    } else if (insideForm) {
      nesting = "form";
    }
    const problems =
      renderer === "canvas"
        ? getProblems({
            resolution,
            parts,
            nesting,
            state: current,
            twoStep: steps.twoStep,
            stepsAllowed,
          })
        : [];

    // The Fields read every field but the Password, which the Password
    // Field supplies itself: a Field set to `password` is not the form's, so
    // it renders nothing on a published page and is never sent.
    const fieldsForFields = useMemo(
      () => resolution.fields?.filter((field) => field.name !== "password"),
      [resolution.fields]
    );

    const root = useMemo<FormRoot>(
      () => ({
        register,
        fields: fieldsForFields,
        site: resolution.site,
        fieldErrors,
        state: current,
        step: shownStep,
      }),
      [
        register,
        fieldsForFields,
        resolution.site,
        fieldErrors,
        current,
        shownStep,
      ]
    );

    return (
      <form
        {...props}
        ref={ref}
        // A submit before the page's script runs posts to the page itself and
        // never puts what the visitor typed into the address bar.
        method="post"
        noValidate={false}
        onSubmit={handleSubmit}
      >
        <CanvasCheck title="Join Form" problems={problems} />
        <FormRootContext.Provider value={root}>
          {children}
        </FormRootContext.Provider>
        <input
          ref={honeypotRef}
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          defaultValue=""
          style={honeypotStyle}
        />
      </form>
    );
  }
);

JoinForm.displayName = "JoinForm";
