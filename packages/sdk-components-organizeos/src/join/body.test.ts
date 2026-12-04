import { expect, test } from "vitest";
import forms from "../__fixtures__/forms.json";
import requestForm from "../__fixtures__/member-signups/request-form.json";
import requestShareCode from "../__fixtures__/member-signups/request-share-code.json";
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
