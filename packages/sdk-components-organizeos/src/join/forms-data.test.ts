import { expect, test } from "vitest";
import forms from "../__fixtures__/forms.json";
import { resolveJoinForm } from "./forms-data";
import {
  emailMaxLength,
  passwordMaxLength,
  passwordMinLength,
  reservedFieldNames,
} from "./states";

const [newsletter, contactForm, membershipForm] = forms.data;
const siteContactSignupId = "5a9e3c71-2f4b-4d8a-b6c0-7e1f9d2a3b45";

const email = {
  name: "email",
  label: "Email",
  type: "email",
  required: true,
  options: null,
  maxLength: 320,
};
const password = {
  name: "password",
  label: "Password",
  type: "password",
  required: true,
  options: null,
  minLength: 8,
  maxLength: 200,
};

test("the package's frozen limits and reserved names", () => {
  expect(passwordMinLength).toBe(8);
  expect(passwordMaxLength).toBe(200);
  expect(emailMaxLength).toBe(320);
  expect([...reservedFieldNames].sort()).toEqual([
    "email",
    "password",
    "website",
  ]);
});

test("the membership form resolves to Email, Password and Full name", () => {
  expect(membershipForm.kind).toBe("membership");
  expect(resolveJoinForm(membershipForm.id, forms)).toEqual({
    formId: membershipForm.id,
    fields: [email, password, membershipForm.fields[0]],
    formFields: [membershipForm.fields[0]],
    unavailable: undefined,
    site: false,
  });
  expect(membershipForm.fields[0]).toMatchObject({
    name: "name",
    label: "Full name",
    required: true,
  });
});

test("a record is trimmed", () => {
  expect(resolveJoinForm(`  ${membershipForm.id} `, forms).formId).toBe(
    membershipForm.id
  );
});

test("no record is none: a Join Form has no org defaults", () => {
  for (const record of [undefined, "", "  ", 42, null]) {
    expect(resolveJoinForm(record, forms)).toEqual({
      formId: undefined,
      fields: undefined,
      formFields: undefined,
      unavailable: "none",
      site: false,
    });
  }
});

test("a newsletter, contact or site contact form is the wrong kind", () => {
  for (const id of [newsletter.id, contactForm.id, siteContactSignupId]) {
    const resolution = resolveJoinForm(id, forms);
    expect(resolution.unavailable, id).toBe("kind");
    expect(resolution.formId, id).toBe(id);
    expect(resolution.fields, id).toBeUndefined();
    expect(resolution.formFields, id).toBeUndefined();
  }
});

test("an unknown id is record, and missing or malformed data is data", () => {
  expect(
    resolveJoinForm("00000000-0000-4000-8000-000000000000", forms).unavailable
  ).toBe("record");
  for (const data of [undefined, null, "forms", { data: "x" }, []]) {
    const resolution = resolveJoinForm(membershipForm.id, data);
    expect(resolution.unavailable).toBe("data");
    expect(resolution.fields).toBeUndefined();
    expect(resolution.site).toBe(false);
  }
});

test("a membership site form resolves with site true", () => {
  const id = "9d1e2f3a-4b5c-4d6e-8f70-1a2b3c4d5e6f";
  const data = {
    data: [
      {
        id,
        kind: "membership",
        site: true,
        name: "Home: Member signup",
        fields: [
          { name: "name", label: "Full name", type: "text", required: true },
          { name: "email", label: "Email", type: "email", required: true },
          { name: "phone", label: "Phone", type: "phone", required: false },
        ],
      },
    ],
  };
  const resolution = resolveJoinForm(id, data);
  expect(resolution.site).toBe(true);
  expect(resolution.unavailable).toBeUndefined();
  expect(resolution.formFields?.map((field) => field.name)).toEqual([
    "name",
    "phone",
  ]);
  expect(resolution.fields?.map((field) => field.name)).toEqual([
    "email",
    "password",
    "name",
    "phone",
  ]);
});

test("the reserved names never become form fields; Email takes the form's own label", () => {
  const id = "11111111-2222-4333-8444-555555555555";
  const data = {
    data: [
      {
        id,
        kind: "membership",
        fields: [
          { name: "website", label: "Website", type: "text", required: false },
          { name: "email", label: "Your email", type: "email", required: true },
          { name: "password", label: "Secret", type: "text", required: true },
          { name: "name", label: "Full name", type: "text", required: true },
        ],
      },
    ],
  };
  const resolution = resolveJoinForm(id, data);
  expect(resolution.formFields?.map((field) => field.name)).toEqual(["name"]);
  expect(resolution.fields?.map((field) => field.name)).toEqual([
    "email",
    "password",
    "name",
  ]);
  expect(resolution.fields?.[0]).toEqual({ ...email, label: "Your email" });
  // the Password is always the package's own config, never the form's
  expect(resolution.fields?.[1]).toEqual(password);
});
