import { expect, test } from "vitest";
import forms from "../__fixtures__/forms.json";
import requestFinish from "../__fixtures__/signups/request-finish.json";
import requestForm from "../__fixtures__/signups/request-form.json";
import requestShareCode from "../__fixtures__/signups/request-share-code.json";
import requestStart from "../__fixtures__/signups/request-start.json";
import type { FormPart } from "../form/context";
import { buildSignupBody } from "./body";
import { resolveSignupForm } from "./forms-data";

const input = (name: string, value: string, step?: 1 | 2): FormPart => ({
  kind: "input",
  name,
  read: () => value,
  ...(step === undefined ? {} : { step }),
});

const fieldsOf = (formId: string) => {
  const { fields } = resolveSignupForm(formId, forms);
  if (fields === undefined) {
    throw new Error("the form did not resolve");
  }
  return fields;
};

const twoStepId = requestStart.form_id;
const twoStepParts = [
  input("email", "ada@example.org", 1),
  input("first_name", "Ada", 1),
  input("phone", "5551234567", 2),
  input("cf_3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b", "3", 2),
];

test("the two-step form is the sixth in forms.json, with its step-2 fields", () => {
  expect(forms.data[5].id).toBe(twoStepId);
  expect(
    forms.data[5].fields.flatMap((field) =>
      "step" in field ? [field.name] : []
    )
  ).toEqual(["phone", "cf_3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b"]);
});

test("the start equals request-start.json: step-1 values only, key order included", () => {
  const body = buildSignupBody({
    formId: twoStepId,
    fields: fieldsOf(twoStepId),
    parts: twoStepParts,
    pagePath: "/",
    honeypot: "",
    shareCode: undefined,
    phase: { kind: "start" },
  });
  expect(JSON.stringify(body)).toBe(JSON.stringify(requestStart));
});

test("the start keeps a key that is on both steps, with its step-1 value", () => {
  const body = buildSignupBody({
    formId: twoStepId,
    fields: fieldsOf(twoStepId),
    parts: [input("first_name", "", 2), ...twoStepParts, input("phone", "", 1)],
    pagePath: "/",
    honeypot: "",
    shareCode: "Code234567",
    phase: { kind: "start" },
  });
  expect(body.fields).toEqual({
    email: "ada@example.org",
    first_name: "Ada",
    phone: "",
  });
  expect(body).toHaveProperty("referral_code", "Code234567");
});

test("the finish equals request-finish.json: every value and the continuation", () => {
  const body = buildSignupBody({
    formId: twoStepId,
    fields: fieldsOf(twoStepId),
    parts: twoStepParts,
    pagePath: "/",
    honeypot: "",
    shareCode: undefined,
    phase: {
      kind: "finish",
      continuation: requestFinish.continuation,
    },
  });
  expect(JSON.stringify(body)).toBe(JSON.stringify(requestFinish));
});

test("a one-step body is unchanged: request-form.json and request-share-code.json", () => {
  const newsletterId = requestForm.form_id;
  const parts = [
    input("email", "ada@example.org"),
    input("first_name", "Ada"),
    input("last_name", "Lovelace"),
  ];
  const common = {
    formId: newsletterId,
    fields: fieldsOf(newsletterId),
    parts,
    pagePath: requestForm.page_path,
    honeypot: "",
  };
  expect(
    JSON.stringify(
      buildSignupBody({
        ...common,
        shareCode: undefined,
        phase: { kind: "one" },
      })
    )
  ).toBe(JSON.stringify(requestForm));
  expect(
    JSON.stringify(
      buildSignupBody({
        ...common,
        pagePath: requestShareCode.page_path,
        shareCode: "Code234567",
        phase: { kind: "one" },
      })
    )
  ).toBe(JSON.stringify(requestShareCode));
});
