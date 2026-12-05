import type { FormFieldConfig } from "../form/context";
import { parseFormsData } from "../signup/forms-data";
import {
  emailMaxLength,
  passwordMaxLength,
  passwordMinLength,
  reservedFieldNames,
} from "./states";

// the builder's State row and Fields logic read them through this subpath
export {
  joinFormStates,
  reservedFieldNames,
  type JoinFormState,
} from "./states";

/**
 * The Password Field's config, the same whatever the Forms data says: the
 * input is a required password input with the package's limits even while the
 * data loads, fails or names an unknown form.
 */
export const passwordFieldConfig: FormFieldConfig = {
  name: "password",
  label: "Password",
  type: "password",
  required: true,
  options: null,
  minLength: passwordMinLength,
  maxLength: passwordMaxLength,
};

const emailFieldConfig = (label: string | undefined): FormFieldConfig => ({
  name: "email",
  label: label ?? "Email",
  type: "email",
  required: true,
  options: null,
  maxLength: emailMaxLength,
});

export type JoinFormResolution = {
  /** The form id to send, undefined with no record. */
  formId: string | undefined;
  /** Email, Password, then the form's fields minus the reserved names. */
  fields: readonly FormFieldConfig[] | undefined;
  /**
   * The form's own fields minus the reserved names, in its order: what the
   * body's `fields` may hold.
   */
  formFields: readonly FormFieldConfig[] | undefined;
  /**
   * Why the block cannot submit, undefined when it can:
   * - "none": no form is picked (a Join Form has no org defaults);
   * - "data": the Forms data is missing or malformed;
   * - "record": the picked form is not in it;
   * - "kind": the picked form is not a membership form.
   */
  unavailable: undefined | "none" | "data" | "record" | "kind";
  /** Whether the block's form is a site form (builder forms spec 9). */
  site: boolean;
};

/** Finds the Join Form's membership form in the Forms data by `record`. */
export const resolveJoinForm = (
  record: unknown,
  data: unknown
): JoinFormResolution => {
  const formId =
    typeof record === "string" && record.trim() !== ""
      ? record.trim()
      : undefined;
  const unavailable = (
    reason: "none" | "data" | "record" | "kind",
    site = false
  ): JoinFormResolution => ({
    formId,
    fields: undefined,
    formFields: undefined,
    unavailable: reason,
    site,
  });
  if (formId === undefined) {
    return unavailable("none");
  }
  const forms = parseFormsData(data);
  if (forms === undefined) {
    return unavailable("data");
  }
  const form = forms.find((item) => item.id === formId);
  if (form === undefined) {
    return unavailable("record");
  }
  if (form.kind !== "membership") {
    return unavailable("kind", form.site);
  }
  const formFields = form.fields.filter(
    (field) => reservedFieldNames.has(field.name) === false
  );
  const email = emailFieldConfig(
    form.fields.find((field) => field.name === "email")?.label
  );
  return {
    formId,
    fields: [email, passwordFieldConfig, ...formFields],
    formFields,
    unavailable: undefined,
    site: form.site,
  };
};
