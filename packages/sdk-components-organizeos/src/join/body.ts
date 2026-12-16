import type { FormFieldConfig, FormPart } from "../form/context";
import { readInputValues, type BodyPhase } from "../form/steps";
import { reservedFieldNames } from "./states";

/**
 * The `POST /api/public/site/v1/member-signups` body. The email and the
 * password have keys of their own; `fields` holds the form's own fields, in
 * its order, and never a reserved name. `shareCode` is sent as
 * `referral_code` only when the page has one.
 *
 * `phase` is which post it is (default `one`, today's body). A start adds
 * `step: "start"`, sends the email and only the step-1 inputs' values, and
 * never a password; a finish adds `step: "finish"` and the continuation to
 * today's body.
 */
export const buildJoinBody = ({
  formId,
  formFields,
  parts,
  pagePath,
  honeypot,
  shareCode,
  phase = { kind: "one" },
}: {
  formId: string;
  formFields: readonly FormFieldConfig[];
  parts: readonly FormPart[];
  pagePath: string;
  honeypot: string;
  shareCode: string | undefined;
  phase?: BodyPhase;
}): {
  step?: "start" | "finish";
  form_id: string;
  continuation?: string;
  email: string;
  password?: string;
  fields: Record<string, string>;
  page_path: string;
  accept_terms: true;
  website: string;
  referral_code?: string;
} => {
  const values = readInputValues(parts, phase);
  const entries: Array<[string, string]> = [];
  for (const field of formFields) {
    if (reservedFieldNames.has(field.name)) {
      continue;
    }
    const value = values.get(field.name);
    if (value !== undefined) {
      entries.push([field.name, value]);
    }
  }
  return {
    ...(phase.kind === "one" ? {} : { step: phase.kind }),
    form_id: formId,
    ...(phase.kind === "finish" ? { continuation: phase.continuation } : {}),
    email: values.get("email") ?? "",
    // the start never carries a password
    ...(phase.kind === "start"
      ? {}
      : { password: values.get("password") ?? "" }),
    fields: Object.fromEntries(entries),
    page_path: pagePath,
    accept_terms: true,
    website: honeypot,
    ...(shareCode === undefined ? {} : { referral_code: shareCode }),
  };
};
