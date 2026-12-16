import type { FormPart } from "./context";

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
