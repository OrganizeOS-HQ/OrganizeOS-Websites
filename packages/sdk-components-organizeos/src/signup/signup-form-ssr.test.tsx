import { renderToString } from "react-dom/server";
import { afterEach, expect, test, vi } from "vitest";
import { ReactSdkContext } from "@webstudio-is/react-sdk/runtime";
import forms from "../__fixtures__/forms.json";
import { Field, FieldInput, FieldLabel, FieldMessage } from "./field";
import { SignupForm } from "./signup-form";
import { SubmitButton } from "./submit-button";

afterEach(() => {
  vi.restoreAllMocks();
});

// A published site renders on the server first (node: no window, no
// document), so a block must render there without touching the browser.
test("renders on the server as a published site does", () => {
  const consoleError = vi.spyOn(console, "error");
  const html = renderToString(
    <ReactSdkContext.Provider
      value={{
        assetBaseUrl: "/",
        imageLoader: ({ src }) => src,
        resources: {},
        breakpoints: [],
        onError: () => {},
      }}
    >
      <SignupForm data={forms} record={forms.data[0].id}>
        <Field field="email">
          <FieldLabel>Email</FieldLabel>
          <FieldInput />
          <FieldMessage />
        </Field>
        <Field field="favorite_color">
          <FieldLabel>Favorite color</FieldLabel>
          <FieldInput />
        </Field>
        <SubmitButton>Sign up</SubmitButton>
      </SignupForm>
    </ReactSdkContext.Provider>
  );
  expect(typeof window).toBe("undefined");
  expect(html).toMatch(/^<form method="post">/);
  expect(html).toContain('name="email"');
  expect(html).toContain('type="email"');
  expect(html).toContain('name="website"');
  // a Field the form lacks renders nothing on a published page
  expect(html).not.toContain("favorite_color");
  expect(html).not.toContain("Favorite color");
  // the canvas check never reaches a published page
  expect(html).not.toContain("data-organizeos-canvas-check");
  expect(consoleError).not.toHaveBeenCalled();
});

// A two-step form renders on the server with step 2 hidden, inert and
// disabled, and without its button: the page works the same before its
// script runs.
test("a two-step form renders step 2 hidden on the server", async () => {
  const { FormStep } = await import("../form/form-step");
  const html = renderToString(
    <ReactSdkContext.Provider
      value={{
        assetBaseUrl: "/",
        imageLoader: ({ src }) => src,
        resources: {},
        breakpoints: [],
        onError: () => {},
      }}
    >
      <SignupForm data={forms} record={forms.data[5].id} step={2}>
        <FormStep step={1}>
          <Field field="email">
            <FieldLabel>Email</FieldLabel>
            <FieldInput />
          </Field>
          <SubmitButton>Next</SubmitButton>
        </FormStep>
        <FormStep step={2}>
          <Field field="phone">
            <FieldLabel>Phone</FieldLabel>
            <FieldInput />
          </Field>
          <SubmitButton>Sign up</SubmitButton>
        </FormStep>
      </SignupForm>
    </ReactSdkContext.Provider>
  );
  expect(html).toMatch(/^<form method="post">/);
  expect(html).toMatch(
    /<div><div><label[^>]*>Email<\/label><input[^>]*name="email"\/><\/div><button type="submit">Next<\/button><\/div>/
  );
  expect(html).toMatch(/<div hidden="" inert="" style="display:none">/);
  expect(html).toMatch(/<input[^>]*disabled=""[^>]*name="phone"/);
  expect(html).not.toContain("Sign up");
  expect(html).not.toContain("step=");
});
