import { renderToString } from "react-dom/server";
import { afterEach, expect, test, vi } from "vitest";
import { ReactSdkContext } from "@webstudio-is/react-sdk/runtime";
import forms from "../__fixtures__/forms.json";
import { Field, FieldInput, FieldLabel, FieldMessage } from "../signup/field";
import { SubmitButton } from "../signup/submit-button";
import { JoinForm } from "./join-form";
import { PasswordField } from "./password-field";
import { TermsLine } from "./terms-line";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const membershipId = forms.data[2].id;

const renderJoinForm = (record: string, data: unknown) =>
  renderToString(
    <ReactSdkContext.Provider
      value={{
        assetBaseUrl: "/",
        imageLoader: ({ src }) => src,
        resources: {},
        breakpoints: [],
        onError: () => {},
      }}
    >
      <JoinForm record={record} data={data}>
        <Field field="name">
          <FieldLabel>Full name</FieldLabel>
          <FieldInput />
        </Field>
        <Field field="email">
          <FieldLabel>Email</FieldLabel>
          <FieldInput />
          <FieldMessage />
        </Field>
        <PasswordField>
          <FieldLabel>Password</FieldLabel>
          <FieldInput
            {...({ value: "designer-value", defaultValue: "other" } as Record<
              string,
              unknown
            >)}
          />
          <FieldMessage />
        </PasswordField>
        <SubmitButton>Join</SubmitButton>
        <TermsLine />
      </JoinForm>
    </ReactSdkContext.Provider>
  );

// A published site renders on the server first (node: no window, no
// document), so the block must render there without touching the browser.
test("renders on the server as a published site does, and calls no fetch", () => {
  const consoleError = vi.spyOn(console, "error");
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  const html = renderJoinForm(membershipId, forms);
  expect(typeof window).toBe("undefined");
  expect(html).toMatch(/^<form method="post">/);
  expect(html).toContain('name="email"');
  expect(html).toContain('maxLength="320"');
  expect(html).toContain('name="website"');
  expect(html).toMatch(
    /<input[^>]*type="password"[^>]*autoComplete="new-password"|<input[^>]*autoComplete="new-password"[^>]*type="password"/
  );
  expect(html).toContain('minLength="8"');
  expect(html).toContain('href="https://app.organizeos.org/terms"');
  expect(html).toContain('href="https://app.organizeos.org/privacy"');
  expect(html).not.toContain("designer-value");
  expect(html).not.toContain("other");
  expect(html).not.toContain("data-organizeos-canvas-check");
  expect(fetchMock).not.toHaveBeenCalled();
  expect(consoleError).not.toHaveBeenCalled();
});

test.each([
  ["data undefined", undefined],
  ["an unknown form", forms],
])("%s: the Password input is a password input with no value", (_c, data) => {
  const html = renderJoinForm(
    data === undefined ? membershipId : "00000000-0000-4000-8000-000000000000",
    data
  );
  const input = html.match(/<input[^>]*name="password"[^>]*>/)?.[0] ?? "";
  expect(input).toContain('type="password"');
  expect(input).toContain('autoComplete="new-password"');
  expect(input).not.toContain("value=");
});
