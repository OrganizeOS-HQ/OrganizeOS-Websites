/**
 * @vitest-environment jsdom
 */
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { ReactSdkContext } from "@webstudio-is/react-sdk/runtime";
import forms from "../__fixtures__/forms.json";
import memberCheckEmail from "../__fixtures__/member-signups/response-check-email.json";
import signupSubscribed from "../__fixtures__/signups/response-subscribed.json";
import { JoinForm } from "../join/join-form";
import { PasswordField } from "../join/password-field";
import { TermsLine } from "../join/terms-line";
import { Field, FieldInput, FieldLabel, FieldMessage } from "../signup/field";
import { SignupForm } from "../signup/signup-form";
import { SubmitButton } from "../signup/submit-button";
import type { Renderer } from "./submit";

// Characterization of the one-step forms, written before the two-step forms
// and passing before and after them: a root with no Form Step renders the
// same markup, posts the same bytes and never posts from the builder. The
// trees mirror the blocks' templates (the stacked and inline Signup Forms,
// the Email & SMS updates and Contact us cards, and Member signup).

const newsletterId = forms.data[0].id;
const membershipId = forms.data[2].id;
const siteFormId = forms.data[4].id;

const Sdk = ({
  renderer,
  children,
}: {
  renderer: Renderer;
  children: ReactNode;
}) => (
  <ReactSdkContext.Provider
    value={{
      assetBaseUrl: "/",
      imageLoader: ({ src }) => src,
      resources: {},
      breakpoints: [],
      onError: () => {},
      renderer,
    }}
  >
    {children}
  </ReactSdkContext.Provider>
);

const TestField = ({ name, label }: { name: string; label: string }) => (
  <Field field={name}>
    <FieldLabel>{label}</FieldLabel>
    <FieldInput />
    <FieldMessage />
  </Field>
);

const stacked = (renderer: Renderer) => (
  <Sdk renderer={renderer}>
    <SignupForm record={newsletterId} data={forms}>
      <div>
        <h2>Sign up for updates</h2>
        <TestField name="email" label="Email" />
        <TestField name="first_name" label="First name" />
        <SubmitButton>Sign up</SubmitButton>
      </div>
    </SignupForm>
  </Sdk>
);

const inline = (renderer: Renderer) => (
  <Sdk renderer={renderer}>
    <SignupForm data={forms}>
      <div>
        <TestField name="email" label="Email" />
        <SubmitButton>Sign up</SubmitButton>
      </div>
    </SignupForm>
  </Sdk>
);

const updatesCard = (renderer: Renderer) => (
  <Sdk renderer={renderer}>
    <SignupForm record={siteFormId} siteForm="contact-signup" data={forms}>
      <h2>Get updates</h2>
      <p>News and actions from us.</p>
      <div>
        <TestField
          name="cf_3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b"
          label="Household size"
        />
        <TestField name="email" label="Email" />
        <SubmitButton>Sign up</SubmitButton>
      </div>
    </SignupForm>
  </Sdk>
);

const joinCard = (renderer: Renderer) => (
  <Sdk renderer={renderer}>
    <JoinForm record={membershipId} siteForm="membership" data={forms}>
      <h2>Become a member</h2>
      <p>Join us.</p>
      <div>
        <TestField name="name" label="Full name" />
        <TestField name="email" label="Email" />
        <PasswordField>
          <FieldLabel>Password</FieldLabel>
          <FieldInput />
          <FieldMessage />
        </PasswordField>
        <SubmitButton>Join</SubmitButton>
        <TermsLine />
      </div>
    </JoinForm>
  </Sdk>
);

describe("one-step markup", () => {
  test("the stacked Signup Form", () => {
    expect(renderToString(stacked(undefined))).toMatchInlineSnapshot(
      `"<form method="post"><div><h2>Sign up for updates</h2><div><label for=":Ra:input">Email</label><input id=":Ra:input" required="" aria-describedby=":Ra:message" type="email" maxLength="2000" autoComplete="email" name="email"/><div id=":Ra:message" hidden=""></div></div><div><label for=":Re:input">First name</label><input id=":Re:input" aria-describedby=":Re:message" type="text" maxLength="2000" autoComplete="given-name" name="first_name"/><div id=":Re:message" hidden=""></div></div><button type="submit">Sign up</button></div><input type="text" tabindex="-1" autoComplete="off" aria-hidden="true" style="position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0, 0, 0, 0);white-space:nowrap;border:0" name="website" value=""/></form>"`
    );
  });

  test("the inline Signup Form", () => {
    expect(renderToString(inline(undefined))).toMatchInlineSnapshot(
      `"<form method="post"><div><div><label for=":R6:input">Email</label><input id=":R6:input" required="" aria-describedby=":R6:message" type="email" maxLength="2000" autoComplete="email" name="email"/><div id=":R6:message" hidden=""></div></div><button type="submit">Sign up</button></div><input type="text" tabindex="-1" autoComplete="off" aria-hidden="true" style="position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0, 0, 0, 0);white-space:nowrap;border:0" name="website" value=""/></form>"`
    );
  });

  test("the Email & SMS updates card", () => {
    expect(renderToString(updatesCard(undefined))).toMatchInlineSnapshot(
      `"<form method="post"><h2>Get updates</h2><p>News and actions from us.</p><div><div><label for=":Ru:input">Household size</label><input id=":Ru:input" aria-describedby=":Ru:message" type="number" maxLength="2000" name="cf_3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b"/><div id=":Ru:message" hidden=""></div></div><div><label for=":R1e:input">Email</label><input id=":R1e:input" required="" aria-describedby=":R1e:message" type="email" maxLength="2000" autoComplete="email" name="email"/><div id=":R1e:message" hidden=""></div></div><button type="submit">Sign up</button></div><input type="text" tabindex="-1" autoComplete="off" aria-hidden="true" style="position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0, 0, 0, 0);white-space:nowrap;border:0" name="website" value=""/></form>"`
    );
  });

  test("the Member signup card", () => {
    expect(renderToString(joinCard(undefined))).toMatchInlineSnapshot(
      `"<form method="post"><h2>Become a member</h2><p>Join us.</p><div><div><label for=":Ru:input">Full name</label><input id=":Ru:input" required="" aria-describedby=":Ru:message" type="text" maxLength="2000" autoComplete="name" name="name"/><div id=":Ru:message" hidden=""></div></div><div><label for=":R1e:input">Email</label><input id=":R1e:input" required="" aria-describedby=":R1e:message" type="email" maxLength="320" autoComplete="email" name="email"/><div id=":R1e:message" hidden=""></div></div><div><label for=":R1u:input">Password</label><input id=":R1u:input" required="" aria-describedby=":R1u:message" type="password" minLength="8" maxLength="200" autoComplete="new-password" name="password"/><div id=":R1u:message" hidden=""></div></div><button type="submit">Join</button><p>By joining, you agree to the<!-- --> <a href="https://app.organizeos.org/terms" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline">Terms of Service</a> <!-- -->and have read the<!-- --> <a href="https://app.organizeos.org/privacy" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline">Privacy Policy</a>.</p></div><input type="text" tabindex="-1" autoComplete="off" aria-hidden="true" style="position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0, 0, 0, 0);white-space:nowrap;border:0" name="website" value=""/></form>"`
    );
  });

  test("the Email & SMS updates card on the canvas", () => {
    const { container } = render(updatesCard("canvas"));
    expect(container.innerHTML).toMatchInlineSnapshot(
      `"<form method="post"><h2>Get updates</h2><p>News and actions from us.</p><div><div><label for=":r0:input">Household size</label><input id=":r0:input" aria-describedby=":r0:message" maxlength="2000" type="number" name="cf_3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b"><div id=":r0:message" hidden=""></div></div><div><label for=":r1:input">Email</label><input id=":r1:input" required="" aria-describedby=":r1:message" maxlength="2000" autocomplete="email" type="email" name="email"><div id=":r1:message" hidden=""></div></div><button type="submit">Sign up</button></div><input tabindex="-1" autocomplete="off" aria-hidden="true" style="position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0px; overflow: hidden; clip: rect(0px, 0px, 0px, 0px); white-space: nowrap; border: 0px;" type="text" value="" name="website"></form>"`
    );
  });
});

const stubFetch = (fixture: { status: number; body: unknown }) => {
  const fetchMock = vi.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit) =>
      Response.json(fixture.body, { status: fixture.status })
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

const fill = (form: HTMLFormElement, name: string, value: string) => {
  const input = form.querySelector(`[name="${name}"]`);
  if (input === null) {
    throw new Error(`no input ${name}`);
  }
  fireEvent.change(input, { target: { value } });
};

// jsdom lays nothing out: an element is rendered unless it, or an ancestor,
// has display none.
const layOut = () =>
  vi
    .spyOn(Element.prototype, "getClientRects")
    .mockImplementation(function (this: Element) {
      let element: Element | null = this;
      while (element !== null) {
        if ((element as HTMLElement).style?.display === "none") {
          return [] as unknown as DOMRectList;
        }
        element = element.parentElement;
      }
      return [{ x: 0, y: 0, width: 10, height: 10 }] as unknown as DOMRectList;
    });

beforeEach(() => {
  window.history.replaceState(null, "", "/get-involved?r=Code234567");
  layOut();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("one-step bodies, byte for byte", () => {
  test("the Email & SMS updates card", async () => {
    const fetchMock = stubFetch(signupSubscribed);
    const { container } = render(updatesCard(undefined));
    const form = container.querySelector("form") as HTMLFormElement;
    fill(form, "cf_3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b", "3");
    fill(form, "email", "ada@example.org");
    fireEvent.submit(form);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls[0][0]).toBe("/api/public/site/v1/signups");
    expect(String(fetchMock.mock.calls[0][1]?.body)).toBe(
      `{"form_id":"${siteFormId}","fields":{"email":"ada@example.org","cf_3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b":"3"},"page_path":"/get-involved","website":"","referral_code":"Code234567"}`
    );
  });

  test("the stacked Signup Form", async () => {
    const fetchMock = stubFetch(signupSubscribed);
    const { container } = render(stacked(undefined));
    const form = container.querySelector("form") as HTMLFormElement;
    fill(form, "email", "ada@example.org");
    fill(form, "first_name", "Ada");
    fireEvent.submit(form);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(String(fetchMock.mock.calls[0][1]?.body)).toBe(
      `{"form_id":"${newsletterId}","fields":{"email":"ada@example.org","first_name":"Ada"},"page_path":"/get-involved","website":"","referral_code":"Code234567"}`
    );
  });

  test("the Member signup card", async () => {
    const fetchMock = stubFetch(memberCheckEmail);
    const { container } = render(joinCard(undefined));
    const form = container.querySelector("form") as HTMLFormElement;
    fill(form, "name", "Ada Lovelace");
    fill(form, "email", "ada@example.org");
    fill(form, "password", "A-good-passw0rd");
    fireEvent.submit(form);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls[0][0]).toBe(
      "/api/public/site/v1/member-signups"
    );
    expect(String(fetchMock.mock.calls[0][1]?.body)).toBe(
      `{"form_id":"${membershipId}","email":"ada@example.org","password":"A-good-passw0rd","fields":{"name":"Ada Lovelace"},"page_path":"/get-involved","accept_terms":true,"website":"","referral_code":"Code234567"}`
    );
  });
});

describe("the builder never posts a one-step form", () => {
  test.each(["canvas", "preview"] as const)("on the %s", async (renderer) => {
    const fetchMock = stubFetch(signupSubscribed);
    for (const tree of [updatesCard, joinCard]) {
      const { container, unmount } = render(tree(renderer));
      const form = container.querySelector("form") as HTMLFormElement;
      fill(form, "email", "ada@example.org");
      fireEvent.submit(form);
      await new Promise((resolve) => setTimeout(resolve, 0));
      unmount();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
