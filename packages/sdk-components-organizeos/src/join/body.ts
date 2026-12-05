import type { FormFieldConfig, FormPart } from "../form/context";
import { reservedFieldNames } from "./states";

/**
 * The `POST /api/public/site/v1/member-signups` body. The email and the
 * password have keys of their own; `fields` holds the form's own fields, in
 * its order, and never a reserved name. `shareCode` is sent as
 * `referral_code` only when the page has one.
 */
export const buildJoinBody = ({
  formId,
  formFields,
  parts,
  pagePath,
  honeypot,
  shareCode,
}: {
  formId: string;
  formFields: readonly FormFieldConfig[];
  parts: readonly FormPart[];
  pagePath: string;
  honeypot: string;
  shareCode: string | undefined;
}): {
  form_id: string;
  email: string;
  password: string;
  fields: Record<string, string>;
  page_path: string;
  accept_terms: true;
  website: string;
  referral_code?: string;
} => {
  const values = new Map<string, string>();
  for (const part of parts) {
    if (
      part.kind !== "input" ||
      part.name === undefined ||
      part.read === undefined
    ) {
      continue;
    }
    // two inputs for one field: keep the one the visitor filled in
    if (values.get(part.name)) {
      continue;
    }
    values.set(part.name, part.read());
  }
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
    form_id: formId,
    email: values.get("email") ?? "",
    password: values.get("password") ?? "",
    fields: Object.fromEntries(entries),
    page_path: pagePath,
    accept_terms: true,
    website: honeypot,
    ...(shareCode === undefined ? {} : { referral_code: shareCode }),
  };
};
