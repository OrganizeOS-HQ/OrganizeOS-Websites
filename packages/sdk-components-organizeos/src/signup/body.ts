import type { FormFieldConfig, FormPart } from "../form/context";
import { readInputValues, type BodyPhase } from "../form/steps";

/**
 * The `POST /api/public/site/v1/signups` body. `shareCode` is the visit's share
 * code, sent as `referral_code` (the platform's name) only when the page has
 * one; without it the key is left out.
 *
 * `phase` is which post it is (default `one`, today's body). A start adds
 * `step: "start"` and sends only the step-1 inputs' values; a finish adds
 * `step: "finish"` and the continuation, with every value.
 */
export const buildSignupBody = ({
  formId,
  fields,
  parts,
  pagePath,
  honeypot,
  shareCode,
  phase = { kind: "one" },
}: {
  formId: string | undefined;
  fields: readonly FormFieldConfig[];
  parts: readonly FormPart[];
  pagePath: string;
  honeypot: string;
  shareCode: string | undefined;
  phase?: BodyPhase;
}) => {
  const values = readInputValues(parts, phase);
  // only the form's own fields, in the form's order
  const entries: Array<[string, string]> = [];
  for (const field of fields) {
    const value = values.get(field.name);
    if (value !== undefined) {
      entries.push([field.name, value]);
    }
  }
  return {
    ...(phase.kind === "one" ? {} : { step: phase.kind }),
    ...(formId === undefined ? {} : { form_id: formId }),
    ...(phase.kind === "finish" ? { continuation: phase.continuation } : {}),
    fields: Object.fromEntries(entries),
    page_path: pagePath,
    website: honeypot,
    ...(shareCode === undefined ? {} : { referral_code: shareCode }),
  };
};
