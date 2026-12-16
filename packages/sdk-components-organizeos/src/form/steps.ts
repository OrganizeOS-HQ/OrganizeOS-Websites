import {
  createContext,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import type { FormPart } from "./context";
import {
  postWithShareCode,
  stateForAnswer,
  type AnswerStates,
  type PlatformAnswer,
  type Renderer,
} from "./submit";

/**
 * Which of a two-step form's posts a body is: `one`, a one-step form's only
 * post (today's body, unchanged); `start`, the step-1 button's post, with the
 * step-1 values only; `finish`, the step-2 button's post, with every value
 * and the continuation the start answered.
 */
export type BodyPhase =
  | { kind: "one" }
  | { kind: "start" }
  | { kind: "finish"; continuation: string };

/**
 * The values the inputs hold, by field name. A start reads only the inputs on
 * step 1; any other phase reads them all. Two inputs for one field: the one
 * the visitor filled in is kept.
 */
export const readInputValues = (
  parts: readonly FormPart[],
  phase: BodyPhase
) => {
  const values = new Map<string, string>();
  for (const part of parts) {
    if (
      part.kind !== "input" ||
      part.name === undefined ||
      part.read === undefined
    ) {
      continue;
    }
    if (phase.kind === "start" && part.step === 2) {
      continue;
    }
    if (values.get(part.name)) {
      continue;
    }
    values.set(part.name, part.read());
  }
  return values;
};

/** A Form Step's `step`: the number 2 is step 2, anything else step 1. */
export const stepNumber = (value: unknown): 1 | 2 => (value === 2 ? 2 : 1);

/**
 * What a Form Step shares with its parts: its number, and whether its root
 * shows it. A part outside any Form Step reads undefined, and is step 1.
 */
export type FormStepValue = { step: 1 | 2; shown: boolean };

export const FormStepContext = createContext<FormStepValue | undefined>(
  undefined
);

/** Whether a root's registered parts make it two-step: a step-2 Form Step. */
export const isTwoStep = (parts: readonly FormPart[]) =>
  parts.some((part) => part.kind === "step" && part.step === 2);

/**
 * The step that holds a field's input: 1 when any input for it is on step 1
 * or outside the steps, 2 when all are on step 2, undefined with none.
 */
export const stepOfField = (
  parts: readonly FormPart[],
  name: string
): 1 | 2 | undefined => {
  let found: 1 | 2 | undefined;
  for (const part of parts) {
    if (part.kind === "input" && part.name === name) {
      if (part.step !== 2) {
        return 1;
      }
      found = 2;
    }
  }
  return found;
};

/**
 * The canvas lines of a two-step root's parts (two-step forms plan P13):
 * where Email sits, a button on each step, a step inside a step, and a Field
 * outside both steps.
 */
export const getStepProblems = (parts: readonly FormPart[]) => {
  const problems: string[] = [];
  const emailSteps = parts.flatMap((part) =>
    part.kind === "field" && part.name === "email" ? [part.step] : []
  );
  if (emailSteps.length > 0 && emailSteps.every((step) => step === 2)) {
    problems.push("Email must be on step 1.");
  }
  const buttonSteps = new Set(
    parts.flatMap((part) => (part.kind === "submit" ? [part.step] : []))
  );
  if (buttonSteps.has(1) === false || buttonSteps.has(2) === false) {
    problems.push("Each step needs its own Submit Button.");
  }
  if (parts.some((part) => part.kind === "step" && part.nested === true)) {
    problems.push("A Form Step sits inside another Form Step.");
  }
  if (parts.some((part) => part.kind === "field" && part.step === undefined)) {
    problems.push("A Field sits outside both steps.");
  }
  return problems;
};

type InputElement = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const controlsOf = (element: Element | null | undefined): InputElement[] =>
  element === null || element === undefined
    ? []
    : (Array.from(
        element.querySelectorAll("input, select, textarea")
      ) as unknown as InputElement[]);

type FocusRequest =
  | { kind: "first"; step: 1 | 2 }
  | { kind: "field"; name: string };

/** What a family tells the steps hook to post one of its two steps. */
export type StepFlow<State extends string> = {
  /** The endpoint, on the page's own origin. */
  path: string;
  /**
   * The body for a phase, or undefined when the form cannot post as laid out
   * (the family reports Unavailable itself). `termsSeen` is true at a finish
   * whose start passed the Join Form's rendered-Terms check.
   */
  prepare: (
    phase: BodyPhase,
    context: { termsSeen: boolean }
  ) => Record<string, unknown> | undefined;
  answerStates: AnswerStates<State>;
  messages: Readonly<Record<State, string>>;
  initial: State;
  submitting: State;
  invalidFieldMessage: string;
  /** The Field Message text for a field the platform refused. */
  fieldMessage: (name: string) => string;
  /** The Join Form's: the Password Field's Message after `invalid_password`. */
  passwordMessage?: string;
  report: (state: State, message: string) => void;
  setFieldErrors: (errors: ReadonlyMap<string, string>) => void;
  /** After a finish the platform took: the family's After submit. */
  finished: (state: State) => void;
};

/**
 * The two-step flow, shared by the Signup Form and the Join Form. A root is
 * two-step while it holds a step-2 Form Step; a one-step root never calls
 * `submit` and posts as it always has.
 *
 * - Step 1's button posts the start. A `continue` answer's continuation is
 *   held in a ref, in memory only: never in state, the DOM, storage, the URL
 *   or a log. Any success shows step 2, with focus on its first control.
 * - Step 2's button posts the finish with every value and the continuation,
 *   or today's one-step body when none is held.
 * - A refused field shows the step that holds its input, marked and focused.
 *   Going back to step 1 drops the continuation, and so do a finish the
 *   platform took and unmounting.
 * - A published page always begins on step 1; the canvas and the preview
 *   follow the root's `step` prop. The canvas never posts; in the preview
 *   step 1's button shows step 2 without posting.
 */
export const useFormSteps = ({
  renderer,
  parts,
  step: stepProp,
  formRef,
}: {
  renderer: Renderer;
  parts: readonly FormPart[];
  step: unknown;
  formRef: RefObject<HTMLFormElement | null>;
}) => {
  const twoStep = isTwoStep(parts);
  const [current, setCurrent] = useState<1 | 2>(() =>
    renderer === undefined ? 1 : stepNumber(stepProp)
  );
  const [seenProp, setSeenProp] = useState(stepProp);
  if (stepProp !== seenProp) {
    setSeenProp(stepProp);
    if (renderer !== undefined) {
      setCurrent(stepNumber(stepProp));
    }
  }

  const continuation = useRef<string | undefined>(undefined);
  const termsSeen = useRef(false);
  const submitting = useRef(false);
  useEffect(
    () => () => {
      continuation.current = undefined;
    },
    []
  );

  const partsRef = useRef(parts);
  useLayoutEffect(() => {
    partsRef.current = parts;
  });

  // Focus moves after the render that shows the step, once its controls
  // are enabled.
  const focusRequest = useRef<FocusRequest | undefined>(undefined);
  const [focusTick, setFocusTick] = useState(0);
  useEffect(() => {
    const request = focusRequest.current;
    focusRequest.current = undefined;
    if (request === undefined) {
      return;
    }
    let controls: InputElement[];
    if (request.kind === "first") {
      const step = partsRef.current.find(
        (part) => part.kind === "step" && part.step === request.step
      );
      controls = controlsOf(step?.element?.());
    } else {
      controls = controlsOf(formRef.current).filter(
        (control) => control.name === request.name
      );
    }
    controls.find((control) => control.disabled === false)?.focus();
  }, [focusTick, formRef]);

  const show = useCallback((step: 1 | 2, focus?: FocusRequest) => {
    if (step === 1) {
      continuation.current = undefined;
    }
    setCurrent(step);
    if (focus !== undefined) {
      focusRequest.current = focus;
      setFocusTick((tick) => tick + 1);
    }
  }, []);

  const refused = <State extends string>(
    answer: PlatformAnswer,
    flow: StepFlow<State>
  ) => {
    const { state, field } = stateForAnswer(answer, flow.answerStates);
    if (
      "error" in answer &&
      answer.error === "invalid_password" &&
      flow.passwordMessage !== undefined
    ) {
      flow.setFieldErrors(new Map([["password", flow.passwordMessage]]));
      flow.report(state, flow.invalidFieldMessage);
      show(2, { kind: "field", name: "password" });
      return;
    }
    if (field !== undefined) {
      flow.setFieldErrors(new Map([[field, flow.fieldMessage(field)]]));
      flow.report(state, flow.invalidFieldMessage);
      const step = stepOfField(partsRef.current, field);
      if (step !== undefined) {
        show(step, { kind: "field", name: field });
      }
      return;
    }
    flow.report(state, flow.messages[state]);
  };

  const submit = <State extends string>(flow: StepFlow<State>) => {
    if (renderer === "canvas" || submitting.current) {
      return;
    }
    if (current === 1) {
      if (renderer === "preview") {
        show(2, { kind: "first", step: 2 });
        return;
      }
      const body = flow.prepare({ kind: "start" }, { termsSeen: false });
      if (body === undefined) {
        return;
      }
      termsSeen.current = true;
      continuation.current = undefined;
      submitting.current = true;
      flow.setFieldErrors(new Map());
      flow.report(flow.submitting, flow.messages[flow.submitting]);
      void postWithShareCode({ renderer, path: flow.path, body }).then(
        (answer) => {
          submitting.current = false;
          if (answer === undefined) {
            return;
          }
          // Any success shows step 2; a start is never the form's success,
          // so its answer never reaches the family's success states. A
          // platform that does not take a start answers invalid_request:
          // step 2 then posts the one-step body.
          if (
            "outcome" in answer ||
            ("error" in answer && answer.error === "invalid_request")
          ) {
            continuation.current =
              "outcome" in answer && answer.outcome === "continue"
                ? answer.continuation
                : undefined;
            flow.report(flow.initial, flow.messages[flow.initial]);
            show(2, { kind: "first", step: 2 });
            return;
          }
          refused(answer, flow);
        }
      );
      return;
    }
    if (renderer === "preview") {
      return;
    }
    const held = continuation.current;
    const body = flow.prepare(
      held === undefined
        ? { kind: "one" }
        : { kind: "finish", continuation: held },
      { termsSeen: termsSeen.current }
    );
    if (body === undefined) {
      return;
    }
    submitting.current = true;
    flow.setFieldErrors(new Map());
    flow.report(flow.submitting, flow.messages[flow.submitting]);
    void postWithShareCode({ renderer, path: flow.path, body }).then(
      (answer) => {
        submitting.current = false;
        if (answer === undefined) {
          return;
        }
        if ("outcome" in answer) {
          const { state } = stateForAnswer(answer, flow.answerStates);
          continuation.current = undefined;
          flow.report(state, flow.messages[state]);
          flow.finished(state);
          return;
        }
        refused(answer, flow);
      }
    );
  };

  return { twoStep, current, submit };
};
