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
import { buildSignupBody } from "./body";
import { useShareCodeCarrier } from "../share-code/use-share-code-carrier";
import {
  isRequiredField,
  parseFormsData,
  resolveSignupForm,
  type SignupFormResolution,
} from "./forms-data";
import { signupsPath, type SignupFormState } from "./states";

/**
 * The text `onStateChange` passes with each state, for a text element the
 * designer binds. Generic on purpose: the platform's own words never reach
 * the visitor.
 */
const stateMessages: Record<SignupFormState, string> = {
  initial: "",
  submitting: "",
  success: "Thank you.",
  "confirm-email": "Check your email to confirm.",
  error: "Something went wrong. Please try again.",
  unavailable: "This form is not available right now.",
};

const invalidFieldMessage = "Please check the form and try again.";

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

const answerStates: AnswerStates<SignupFormState> = {
  outcomes: {
    subscribed: "success",
    received: "success",
    confirm_email: "confirm-email",
  },
  success: "success",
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

/**
 * Whether a field the form requires has no Field Input to collect it. The
 * post would go without it, and the platform's invalid_field answer would
 * name a field with no Field Message to show it on, so the visitor could
 * never get past the generic error: the form is unavailable as laid out.
 */
const lacksRequiredInput = (
  fields: readonly FormFieldConfig[],
  parts: readonly FormPart[]
) => {
  const collected = new Set<string>();
  for (const part of parts) {
    if (
      part.kind === "input" &&
      part.name !== undefined &&
      part.read !== undefined
    ) {
      collected.add(part.name);
    }
  }
  return fields.some(
    (field) => isRequiredField(field) && collected.has(field.name) === false
  );
};

/** What the canvas check reports for a Signup Form. */
const getProblems = ({
  resolution,
  parts,
  nesting,
  state,
  twoStep,
  stepsAllowed,
}: {
  resolution: SignupFormResolution;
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
  if (resolution.unavailable === "data") {
    problems.push(
      "Its Forms data is missing or did not load, so its form cannot be found and the live site shows the Unavailable state."
    );
  }
  if (resolution.unavailable === "record") {
    problems.push(
      "Its form is not available: unpublished, deleted, or not offered to websites. Pick another form, or none for the org defaults."
    );
  }
  if (resolution.unavailable === "kind") {
    problems.push(
      "Its form is a membership form, which a Signup Form cannot submit. Pick a newsletter or contact form."
    );
  }
  const { fields } = resolution;
  // The template hides the form's content in the other states, which
  // unmounts its parts: a check then would report parts that are only hidden.
  if (fields === undefined || formContentStates.has(state) === false) {
    return problems;
  }
  const fieldNames = new Set<string>();
  let hasSubmit = false;
  for (const part of parts) {
    if (part.kind === "field" && part.name !== undefined) {
      fieldNames.add(part.name);
    }
    if (part.kind === "submit") {
      hasSubmit = true;
    }
  }
  const missing = fields.filter(
    (field) => isRequiredField(field) && fieldNames.has(field.name) === false
  );
  if (missing.some((field) => field.name === "email")) {
    problems.push("Add a Field for email: the form requires it.");
  }
  if (hasSubmit === false) {
    problems.push("Add a Submit Button.");
  }
  if (twoStep) {
    problems.push(...getStepProblems(parts));
  }
  // A site form's live definition follows the site's publish (builder forms
  // spec D6): a Field added or removed since is the normal state, not a
  // problem, until the next publish brings the definition in step.
  if (resolution.site) {
    for (const name of fieldNames) {
      if (name === "") {
        problems.push("A Field has no form field. Set one in its settings.");
      }
    }
    return problems;
  }
  for (const field of missing) {
    if (field.name !== "email") {
      problems.push(
        `Add a Field for "${field.label}" (${field.name}): the form requires it.`
      );
    }
  }
  const known = new Set(fields.map((field) => field.name));
  for (const name of fieldNames) {
    if (name === "") {
      problems.push("A Field has no form field. Set one in its settings.");
    } else if (known.has(name) === false) {
      problems.push(
        `A Field is set to "${name}", which its form does not have.`
      );
    }
  }
  return problems;
};

type SignupFormProps = Omit<ComponentProps<"form">, "action" | "onSubmit"> & {
  /** The form's id, from the Forms data. Empty for the org defaults. */
  record?: string;
  /** The builder-only mark of a site form's block, its form's kind. */
  siteForm?: string;
  /** The `GET /v1/forms` body, `{ data: Form[] }`: the project's Forms preset. */
  data?: unknown;
  /** Reveals a state on the canvas; bound to the template's `formState` variable. */
  state?: SignupFormState;
  /**
   * The step a two-step form shows on the canvas, bound to the `formStep`
   * variable. A published page always begins on step 1.
   */
  step?: unknown;
  /** Called with each new state and a generic message for it. */
  onStateChange?: (state: SignupFormState, message: string) => void;
  /** After a successful signup: show the Success state, or go to `actionPage`. */
  action?: "state" | "page";
  actionPage?: string;
};

/**
 * Signup Form: the root of the signup block. Renders the `<form>`, finds its
 * form in `data` by `record` (or uses the org defaults), and on a published
 * site posts what its parts collect to the platform's signups endpoint on the
 * page's own origin. On the canvas it checks its parts and draws a warning on
 * itself; the canvas and the preview never post.
 */
export const SignupForm = forwardRef<ElementRef<"form">, SignupFormProps>(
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
      () => resolveSignupForm(record, data),
      [record, data]
    );
    // Two steps take a site form of the contact-signup kind: never the org
    // defaults, a CRM form or Contact us.
    const stepsAllowed = useMemo(
      () =>
        resolution.site &&
        resolution.formId !== undefined &&
        parseFormsData(data)?.find((form) => form.id === resolution.formId)
          ?.kind === "contact-signup",
      [resolution, data]
    );
    const { parts, register } = usePartRegistry();
    const formRef = useRef<HTMLFormElement | null>(null);
    const ref = useMergedRef(forwardedRef, formRef);
    // a link the designer put inside the form carries the visit's share code
    useShareCodeCarrier({ rootRef: formRef, renderer });
    const honeypotRef = useRef<HTMLInputElement>(null);
    const steps = useFormSteps({ renderer, parts, step: stepProp, formRef });
    const shownStep = steps.current;

    // The current state follows the state prop (the bound variable, or the
    // design-time selector on the canvas) and moves on with a submission, so
    // the parts are right even when no variable is bound.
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
    const report = useCallback((next: SignupFormState, message: string) => {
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

    const stepFlow: StepFlow<SignupFormState> = {
      path: signupsPath,
      prepare: (phase: BodyPhase) => {
        const { formId, fields } = resolution;
        if (
          resolution.unavailable !== undefined ||
          stepsAllowed === false ||
          fields === undefined ||
          lacksRequiredInput(fields, parts)
        ) {
          report("unavailable", stateMessages.unavailable);
          return;
        }
        return buildSignupBody({
          formId,
          fields,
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
      report,
      setFieldErrors,
      finished: (next) => {
        if (
          next === "success" &&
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
      const { formId, fields } = resolution;
      if (
        resolution.unavailable !== undefined ||
        fields === undefined ||
        lacksRequiredInput(fields, parts)
      ) {
        report("unavailable", stateMessages.unavailable);
        return;
      }
      const body = buildSignupBody({
        formId,
        fields,
        parts,
        pagePath: window.location.pathname,
        honeypot: honeypotRef.current?.value ?? "",
        // read at submit, never while rendering
        shareCode: readPageShareCode(),
      });
      submitting.current = true;
      setFieldErrors(new Map());
      report("submitting", stateMessages.submitting);
      void postWithShareCode({ renderer, path: signupsPath, body }).then(
        (answer) => {
          submitting.current = false;
          if (answer === undefined) {
            return;
          }
          const { state: next, field } = stateForAnswer(answer, answerStates);
          if (field !== undefined) {
            const config = fields.find((item) => item.name === field);
            setFieldErrors(new Map([[field, fieldErrorMessage(config)]]));
          }
          report(
            next,
            field === undefined ? stateMessages[next] : invalidFieldMessage
          );
          if (
            next === "success" &&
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
    // submit, and the upstream Form's content model is not ours to change.
    // Moving an instance on the canvas remounts it, so checking on mount is
    // enough.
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

    const root = useMemo<FormRoot>(
      () => ({
        register,
        fields: resolution.fields,
        site: resolution.site,
        fieldErrors,
        state: current,
        step: shownStep,
      }),
      [
        register,
        resolution.fields,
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
        <CanvasCheck title="Signup Form" problems={problems} />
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

SignupForm.displayName = "SignupForm";
