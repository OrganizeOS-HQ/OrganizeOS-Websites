import { describe, expect, test } from "vitest";
import forms from "../__fixtures__/forms.json";
import requestForm from "../__fixtures__/member-signups/request-form.json";
import requestShareCode from "../__fixtures__/member-signups/request-share-code.json";
import requestStart from "../__fixtures__/member-signups/request-start.json";
import requestFinish from "../__fixtures__/member-signups/request-finish.json";
import type { FormFieldConfig, FormPart } from "../form/context";
import { buildJoinBody } from "./body";
import { resolveJoinForm } from "./forms-data";

const membershipForm = forms.data[2];

const input = (name: string, value: string): FormPart => ({
  kind: "input",
  name,
  read: () => value,
});

const filled = [
  input("email", "ada@example.org"),
  input("password", "A-good-passw0rd"),
  input("name", "Ada Lovelace"),
];

const formFields = () => {
  const { formFields } = resolveJoinForm(membershipForm.id, forms);
  if (formFields === undefined) {
    throw new Error("the membership form did not resolve");
  }
  return formFields;
};

test("the body for the membership form equals request-form.json, key order included", () => {
  const body = buildJoinBody({
    formId: membershipForm.id,
    formFields: formFields(),
    parts: filled,
    pagePath: "/get-involved/join",
    honeypot: "",
    shareCode: undefined,
  });
  expect(JSON.stringify(body)).toBe(JSON.stringify(requestForm));
});

test("with a share code it equals request-share-code.json", () => {
  const body = buildJoinBody({
    formId: membershipForm.id,
    formFields: formFields(),
    parts: filled,
    pagePath: "/get-involved/join",
    honeypot: "",
    shareCode: "Code234567",
  });
  expect(JSON.stringify(body)).toBe(JSON.stringify(requestShareCode));
});

test("the password is never in fields, even when the form lists it", () => {
  const listing: FormFieldConfig[] = [
    {
      name: "password",
      label: "P",
      type: "text",
      required: true,
      options: null,
    },
    { name: "email", label: "E", type: "email", required: true, options: null },
    {
      name: "website",
      label: "W",
      type: "text",
      required: false,
      options: null,
    },
    { name: "name", label: "N", type: "text", required: true, options: null },
  ];
  const body = buildJoinBody({
    formId: membershipForm.id,
    formFields: listing,
    parts: [...filled, input("website", "spam")],
    pagePath: "/join",
    honeypot: "",
    shareCode: undefined,
  });
  expect(body.fields).toEqual({ name: "Ada Lovelace" });
  expect(body.password).toBe("A-good-passw0rd");
  expect(body.email).toBe("ada@example.org");
  expect(body.website).toBe("");
  // the password appears once in the serialized body
  expect(JSON.stringify(body).split("A-good-passw0rd")).toHaveLength(2);
});

test("with no password input the password is empty", () => {
  const body = buildJoinBody({
    formId: membershipForm.id,
    formFields: formFields(),
    parts: [input("email", "ada@example.org"), input("name", "Ada")],
    pagePath: "/join",
    honeypot: "",
    shareCode: undefined,
  });
  expect(body.password).toBe("");
  expect(Object.keys(body.fields)).toEqual(["name"]);
});

test("two inputs for one field: the filled one is sent", () => {
  const body = buildJoinBody({
    formId: membershipForm.id,
    formFields: formFields(),
    parts: [
      input("email", ""),
      input("email", "ada@example.org"),
      input("password", ""),
      input("password", "A-good-passw0rd"),
      input("name", ""),
      input("name", "Ada Lovelace"),
    ],
    pagePath: "/join",
    honeypot: "",
    shareCode: undefined,
  });
  expect(body.email).toBe("ada@example.org");
  expect(body.password).toBe("A-good-passw0rd");
  expect(body.fields).toEqual({ name: "Ada Lovelace" });
});

test("fields follow formFields' order and leave out a field with no input, or one not in formFields", () => {
  const listing: FormFieldConfig[] = [
    {
      name: "phone",
      label: "Phone",
      type: "phone",
      required: false,
      options: null,
    },
    { name: "name", label: "N", type: "text", required: true, options: null },
    {
      name: "city",
      label: "City",
      type: "text",
      required: false,
      options: null,
    },
  ];
  const body = buildJoinBody({
    formId: membershipForm.id,
    formFields: listing,
    parts: [...filled, input("phone", "555"), input("favorite_color", "red")],
    pagePath: "/join",
    honeypot: "bot",
    shareCode: undefined,
  });
  expect(Object.entries(body.fields)).toEqual([
    ["phone", "555"],
    ["name", "Ada Lovelace"],
  ]);
  expect(body.website).toBe("bot");
  expect(body.accept_terms).toBe(true);
  expect("referral_code" in body).toBe(false);
});

// Two-step site forms.
describe("two steps", () => {
  const twoStepForm = forms.data[6];
  const stepped = (name: string, value: string, step: 1 | 2): FormPart => ({
    kind: "input",
    name,
    read: () => value,
    step,
  });
  const twoStepParts = [
    stepped("name", "Ada Lovelace", 1),
    stepped("email", "ada@example.org", 1),
    stepped("phone", "5551234567", 2),
    stepped("cf_9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b", "Local 42", 2),
    stepped("password", "A-good-passw0rd", 2),
  ];
  const twoStepFields = () => {
    const { formFields } = resolveJoinForm(twoStepForm.id, forms);
    if (formFields === undefined) {
      throw new Error("the two-step membership form did not resolve");
    }
    return formFields;
  };

  test("the two-step membership form is the seventh in forms.json", () => {
    expect(twoStepForm.id).toBe(requestStart.form_id);
    expect(twoStepForm.kind).toBe("membership");
  });

  test("the start equals request-start.json, with no password even when one is typed", () => {
    for (const passwordStep of [1, 2] as const) {
      const body = buildJoinBody({
        formId: twoStepForm.id,
        formFields: twoStepFields(),
        parts: [
          ...twoStepParts.slice(0, 4),
          stepped("password", "A-good-passw0rd", passwordStep),
        ],
        pagePath: "/get-involved/join",
        honeypot: "",
        shareCode: "Code234567",
        phase: { kind: "start" },
      });
      expect(JSON.stringify(body)).toBe(JSON.stringify(requestStart));
      expect(JSON.stringify(body)).not.toContain("A-good-passw0rd");
    }
  });

  test("the finish equals request-finish.json", () => {
    const body = buildJoinBody({
      formId: twoStepForm.id,
      formFields: twoStepFields(),
      parts: twoStepParts,
      pagePath: "/get-involved/join",
      honeypot: "",
      shareCode: "Code234567",
      phase: { kind: "finish", continuation: requestFinish.continuation },
    });
    expect(JSON.stringify(body)).toBe(JSON.stringify(requestFinish));
  });

  test("phase one is today's body", () => {
    const body = buildJoinBody({
      formId: membershipForm.id,
      formFields: formFields(),
      parts: filled,
      pagePath: "/get-involved/join",
      honeypot: "",
      shareCode: "Code234567",
      phase: { kind: "one" },
    });
    expect(JSON.stringify(body)).toBe(JSON.stringify(requestShareCode));
  });
});
