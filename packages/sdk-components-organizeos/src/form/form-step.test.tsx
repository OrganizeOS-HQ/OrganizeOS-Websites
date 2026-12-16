/**
 * @vitest-environment jsdom
 */
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { ReactSdkContext } from "@webstudio-is/react-sdk/runtime";
import forms from "../__fixtures__/forms.json";
import memberCheckEmail from "../__fixtures__/member-signups/response-check-email.json";
import memberContinue from "../__fixtures__/member-signups/response-continue.json";
import memberFinish from "../__fixtures__/member-signups/request-finish.json";
import memberInvalidPassword from "../__fixtures__/member-signups/response-invalid-password.json";
import memberInviteOnly from "../__fixtures__/member-signups/response-invite-only.json";
import memberStart from "../__fixtures__/member-signups/request-start.json";
import signupConfirmEmail from "../__fixtures__/signups/response-confirm-email.json";
import signupFinish from "../__fixtures__/signups/request-finish.json";
import signupInvalidRequest from "../__fixtures__/signups/response-invalid-request.json";
import signupRateLimited from "../__fixtures__/signups/response-rate-limited.json";
import signupStart from "../__fixtures__/signups/request-start.json";
import signupSubscribed from "../__fixtures__/signups/response-subscribed.json";
import signupUnavailable from "../__fixtures__/signups/response-unavailable.json";
import { JoinForm } from "../join/join-form";
import { PasswordField } from "../join/password-field";
import { TermsLine } from "../join/terms-line";
import { Field, FieldInput, FieldLabel, FieldMessage } from "../signup/field";
import { SignupForm } from "../signup/signup-form";
import { SubmitButton } from "../signup/submit-button";
import { navigateTo } from "./navigate";
import { FormStep } from "./form-step";
import type { Renderer } from "./submit";

vi.mock("./navigate", () => ({ navigateTo: vi.fn(() => true) }));

const twoStepId = signupStart.form_id;
const twoStepMembershipId = memberStart.form_id;
const newsletterId = forms.data[0].id;
const household = "cf_3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b";
const local = "cf_9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b";
const continuation = signupFinish.continuation;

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

type SignupOptions = {
  renderer?: Renderer;
  record?: string;
  step?: unknown;
  action?: "state" | "page";
  actionPage?: string;
  onStateChange?: (state: string, message: string) => void;
  stepOne?: ReactNode;
  stepTwo?: ReactNode;
  outside?: ReactNode;
};

const defaultStepOne = (
  <>
    <TestField name="email" label="Email" />
    <TestField name="first_name" label="First name" />
    <SubmitButton>Next</SubmitButton>
  </>
);

const defaultStepTwo = (
  <>
    <TestField name="phone" label="Phone" />
    <TestField name={household} label="Household size" />
    <SubmitButton>Sign up</SubmitButton>
  </>
);

const Signup = ({
  renderer,
  record = twoStepId,
  step,
  action,
  actionPage,
  onStateChange,
  stepOne = defaultStepOne,
  stepTwo = defaultStepTwo,
  outside,
}: SignupOptions) => (
  <Sdk renderer={renderer}>
    <SignupForm
      record={record}
      siteForm="contact-signup"
      data={forms}
      step={step}
      action={action}
      actionPage={actionPage}
      onStateChange={onStateChange}
    >
      <div>
        <FormStep step={1} data-testid="step-1">
          {stepOne}
        </FormStep>
        <FormStep step={2} data-testid="step-2">
          {stepTwo}
        </FormStep>
        {outside}
      </div>
    </SignupForm>
  </Sdk>
);

type JoinOptions = {
  renderer?: Renderer;
  record?: string;
  action?: "state" | "page";
  actionPage?: string;
  onStateChange?: (state: string, message: string) => void;
  termsOnStepTwo?: boolean;
};

const Join = ({
  renderer,
  record = twoStepMembershipId,
  action,
  actionPage,
  onStateChange,
  termsOnStepTwo = false,
}: JoinOptions) => (
  <Sdk renderer={renderer}>
    <JoinForm
      record={record}
      siteForm="membership"
      data={forms}
      action={action}
      actionPage={actionPage}
      onStateChange={onStateChange}
    >
      <FormStep step={1} data-testid="step-1">
        <TestField name="name" label="Full name" />
        <TestField name="email" label="Email" />
        <SubmitButton>Next</SubmitButton>
        {termsOnStepTwo === false && <TermsLine />}
      </FormStep>
      <FormStep step={2} data-testid="step-2">
        <TestField name="phone" label="Phone" />
        <TestField name={local} label="Union local" />
        <PasswordField>
          <FieldLabel>Password</FieldLabel>
          <FieldInput />
          <FieldMessage />
        </PasswordField>
        <SubmitButton>Join</SubmitButton>
        {termsOnStepTwo && <TermsLine />}
      </FormStep>
    </JoinForm>
  </Sdk>
);

type Fixture = { status: number; body: unknown };

/** A fetch that gives the answers in turn, one a request. */
const answerInTurn = (...answers: Array<Fixture | "network">) => {
  const fetchMock = vi.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit) => {
      const answer = answers.shift();
      if (answer === undefined) {
        throw new Error("one request too many");
      }
      if (answer === "network") {
        throw new TypeError("Failed to fetch");
      }
      return Response.json(answer.body, { status: answer.status });
    }
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

const continueWith = (value: string): Fixture => ({
  status: 200,
  body: { outcome: "continue", continuation: value },
});

const bodies = (fetchMock: ReturnType<typeof answerInTurn>) =>
  fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));

const formOf = (container: HTMLElement) =>
  container.querySelector("form") as HTMLFormElement;

const stepElement = (container: HTMLElement, step: 1 | 2) =>
  container.querySelector(`[data-testid="step-${step}"]`) as HTMLElement;

const inputNamed = (container: HTMLElement, name: string) =>
  formOf(container).querySelector(
    `[name="${name}"]`
  ) as HTMLInputElement | null;

const fill = (container: HTMLElement, name: string, value: string) => {
  const input = inputNamed(container, name);
  if (input === null) {
    throw new Error(`no input ${name}`);
  }
  fireEvent.change(input, { target: { value } });
};

const isShown = (container: HTMLElement, step: 1 | 2) => {
  const element = stepElement(container, step);
  return element.hidden === false && element.style.display !== "none";
};

const submit = (container: HTMLElement) => fireEvent.submit(formOf(container));

/** Lets a post's answer land. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve)));

const fillStepOne = (container: HTMLElement) => {
  fill(container, "email", "ada@example.org");
  fill(container, "first_name", "Ada");
};

const fillStepTwo = (container: HTMLElement) => {
  fill(container, "phone", "5551234567");
  fill(container, household, "3");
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
  window.history.replaceState(null, "", "/");
  layOut();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.mocked(navigateTo).mockClear();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

describe("a two-step Signup Form, published", () => {
  test("step 2 is hidden, inert and disabled, with no button; the step prop adds no attribute", () => {
    const { container } = render(<Signup step={2} />);
    const two = stepElement(container, 2);
    expect(two.hidden).toBe(true);
    expect(two.style.display).toBe("none");
    expect(two.hasAttribute("inert")).toBe(true);
    expect(isShown(container, 1)).toBe(true);
    expect(stepElement(container, 1).hasAttribute("inert")).toBe(false);
    expect(inputNamed(container, "phone")?.disabled).toBe(true);
    expect(inputNamed(container, household)?.disabled).toBe(true);
    expect(inputNamed(container, "email")?.disabled).toBe(false);
    expect(two.querySelector("button")).toBeNull();
    expect(formOf(container).hasAttribute("step")).toBe(false);
  });

  test("a required, empty step-2 input never blocks step 1", () => {
    const { container } = render(<Signup />);
    expect(inputNamed(container, household)?.required).toBe(true);
    fillStepOne(container);
    expect(formOf(container).checkValidity()).toBe(true);
  });

  test("Next posts the start, shows step 2 and focuses its first input; the finish sends every value", async () => {
    const fetchMock = answerInTurn(
      continueWith(continuation),
      signupConfirmEmail
    );
    const onStateChange = vi.fn();
    const { container } = render(<Signup onStateChange={onStateChange} />);
    fillStepOne(container);
    fill(container, "phone", "typed before step 2 shows");
    submit(container);
    await settle();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/public/site/v1/signups");
    expect(bodies(fetchMock)[0]).toEqual(signupStart);
    expect(isShown(container, 2)).toBe(true);
    expect(isShown(container, 1)).toBe(false);
    expect(document.activeElement).toBe(inputNamed(container, "phone"));
    expect(onStateChange.mock.calls.map(([state]) => state)).toEqual([
      "submitting",
      "initial",
    ]);
    fillStepTwo(container);
    submit(container);
    await settle();
    expect(JSON.stringify(bodies(fetchMock)[1])).toBe(
      JSON.stringify(signupFinish)
    );
    expect(onStateChange.mock.calls.at(-1)?.[0]).toBe("confirm-email");
  });

  test("a second Next while the start is out posts nothing", async () => {
    const fetchMock = answerInTurn(continueWith(continuation));
    const { container } = render(<Signup />);
    fillStepOne(container);
    submit(container);
    submit(container);
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("Enter's button: off the canvas the hidden step's button is absent, so the form's first is the shown step's", async () => {
    answerInTurn(continueWith(continuation));
    const { container } = render(<Signup />);
    const first = () =>
      formOf(container).querySelector('button[type="submit"]');
    expect(first()?.textContent).toBe("Next");
    expect(formOf(container).querySelectorAll("button")).toHaveLength(1);
    fillStepOne(container);
    submit(container);
    await settle();
    expect(first()?.textContent).toBe("Sign up");
    expect(formOf(container).querySelectorAll("button")).toHaveLength(1);
  });

  test.each([
    [
      "continue without a continuation",
      { status: 200, body: { outcome: "continue" } },
    ],
    ["an unknown success", { status: 200, body: { outcome: "added_later" } }],
    ["a one-step success", signupSubscribed],
  ])(
    "%s shows step 2, whose button posts the one-step body",
    async (_c, answer) => {
      const fetchMock = answerInTurn(answer as Fixture, signupSubscribed);
      const onStateChange = vi.fn();
      const { container } = render(<Signup onStateChange={onStateChange} />);
      fillStepOne(container);
      submit(container);
      await settle();
      expect(isShown(container, 2)).toBe(true);
      expect(onStateChange).not.toHaveBeenCalledWith(
        "success",
        expect.anything()
      );
      fillStepTwo(container);
      submit(container);
      await settle();
      const { step: _step, ...oneStep } = signupFinish;
      const { continuation: _held, ...withoutContinuation } = oneStep;
      expect(bodies(fetchMock)[1]).toEqual(withoutContinuation);
      expect(bodies(fetchMock)[1]).not.toHaveProperty("step");
      expect(onStateChange.mock.calls.at(-1)?.[0]).toBe("success");
    }
  );

  test("a start refused as invalid_request, even without the share code, shows step 2 and posts the one-step body", async () => {
    window.history.replaceState(null, "", "/?r=Code234567");
    const fetchMock = answerInTurn(
      signupInvalidRequest,
      signupInvalidRequest,
      signupSubscribed
    );
    const { container } = render(<Signup />);
    fillStepOne(container);
    submit(container);
    await settle();
    expect(bodies(fetchMock)[0]).toHaveProperty("referral_code");
    expect(bodies(fetchMock)[1]).not.toHaveProperty("referral_code");
    expect(isShown(container, 2)).toBe(true);
    fillStepTwo(container);
    submit(container);
    await settle();
    expect(bodies(fetchMock)[2]).not.toHaveProperty("step");
    expect(bodies(fetchMock)[2]).not.toHaveProperty("continuation");
  });

  test("a finish refusing a step-1 field shows step 1, marked and focused; Next starts again and the finish keeps step 2's values", async () => {
    const fetchMock = answerInTurn(
      continueWith(continuation),
      { status: 422, body: { error: "invalid_field", field: "first_name" } },
      continueWith("N".repeat(43)),
      signupSubscribed
    );
    const { container } = render(<Signup />);
    fillStepOne(container);
    submit(container);
    await settle();
    fillStepTwo(container);
    submit(container);
    await settle();
    expect(isShown(container, 1)).toBe(true);
    const firstName = inputNamed(container, "first_name");
    expect(firstName?.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(firstName);
    fill(container, "first_name", "Augusta");
    submit(container);
    await settle();
    expect(bodies(fetchMock)[2]).toMatchObject({
      step: "start",
      fields: { email: "ada@example.org", first_name: "Augusta" },
    });
    expect(isShown(container, 2)).toBe(true);
    submit(container);
    await settle();
    expect(bodies(fetchMock)[3]).toMatchObject({
      step: "finish",
      continuation: "N".repeat(43),
      fields: {
        email: "ada@example.org",
        first_name: "Augusta",
        phone: "5551234567",
        [household]: "3",
      },
    });
  });

  test("a start refusing a field the page puts on step 2 shows step 2, with no continuation", async () => {
    const fetchMock = answerInTurn(
      { status: 422, body: { error: "invalid_field", field: "phone" } },
      signupSubscribed
    );
    const { container } = render(<Signup />);
    fillStepOne(container);
    submit(container);
    await settle();
    expect(isShown(container, 2)).toBe(true);
    expect(document.activeElement).toBe(inputNamed(container, "phone"));
    fillStepTwo(container);
    submit(container);
    await settle();
    expect(bodies(fetchMock)[1]).not.toHaveProperty("continuation");
  });

  test("a refused field with no input on the page reports Error and stays", async () => {
    answerInTurn({
      status: 422,
      body: { error: "invalid_field", field: "favorite_color" },
    });
    const onStateChange = vi.fn();
    const { container } = render(<Signup onStateChange={onStateChange} />);
    fillStepOne(container);
    submit(container);
    await settle();
    expect(isShown(container, 1)).toBe(true);
    expect(onStateChange.mock.calls.at(-1)?.[0]).toBe("error");
  });

  test.each([
    ["rate_limited", signupRateLimited],
    ["unavailable", signupUnavailable],
    ["a network error", "network" as const],
  ])(
    "%s at the start reports Error and stays on step 1",
    async (_c, answer) => {
      const fetchMock = answerInTurn(answer, continueWith(continuation));
      const onStateChange = vi.fn();
      const { container } = render(<Signup onStateChange={onStateChange} />);
      fillStepOne(container);
      submit(container);
      await settle();
      expect(isShown(container, 1)).toBe(true);
      expect(onStateChange.mock.calls.at(-1)?.[0]).toBe("error");
      submit(container);
      await settle();
      expect(bodies(fetchMock)[1]).toHaveProperty("step", "start");
    }
  );

  test.each([
    ["rate_limited", signupRateLimited],
    ["unavailable", signupUnavailable],
    ["a network error", "network" as const],
  ])(
    "%s at the finish stays on step 2 and keeps the continuation",
    async (_c, answer) => {
      const fetchMock = answerInTurn(
        continueWith(continuation),
        answer,
        signupSubscribed
      );
      const onStateChange = vi.fn();
      const { container } = render(<Signup onStateChange={onStateChange} />);
      fillStepOne(container);
      submit(container);
      await settle();
      fillStepTwo(container);
      submit(container);
      await settle();
      expect(isShown(container, 2)).toBe(true);
      expect(onStateChange.mock.calls.at(-1)?.[0]).toBe("error");
      submit(container);
      await settle();
      expect(bodies(fetchMock)[2]).toMatchObject({
        step: "finish",
        continuation,
      });
    }
  );

  test("the continuation reaches neither the DOM, onStateChange nor web storage", async () => {
    answerInTurn(continueWith(continuation), signupSubscribed);
    const onStateChange = vi.fn();
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const { container } = render(<Signup onStateChange={onStateChange} />);
    fillStepOne(container);
    submit(container);
    await settle();
    expect(document.documentElement.outerHTML).not.toContain(continuation);
    expect(JSON.stringify(onStateChange.mock.calls)).not.toContain(
      continuation
    );
    expect(setItem).not.toHaveBeenCalled();
    expect(window.location.href).not.toContain(continuation);
    fillStepTwo(container);
    submit(container);
    await settle();
    expect(JSON.stringify(onStateChange.mock.calls)).not.toContain(
      continuation
    );
  });

  test("unmounting drops the continuation: a new mount starts again", async () => {
    const fetchMock = answerInTurn(
      continueWith(continuation),
      continueWith("M".repeat(43))
    );
    const first = render(<Signup />);
    fillStepOne(first.container);
    submit(first.container);
    await settle();
    first.unmount();
    const second = render(<Signup />);
    expect(isShown(second.container, 1)).toBe(true);
    fillStepOne(second.container);
    submit(second.container);
    await settle();
    expect(bodies(fetchMock)[1]).toHaveProperty("step", "start");
  });

  test("a published root whose step resolves to 2 shows step 1 and posts no finish", async () => {
    const fetchMock = answerInTurn(continueWith(continuation));
    const { container, rerender } = render(<Signup step={2} />);
    expect(isShown(container, 1)).toBe(true);
    rerender(<Signup step={2} />);
    expect(isShown(container, 1)).toBe(true);
    fillStepOne(container);
    submit(container);
    await settle();
    expect(bodies(fetchMock)[0]).toHaveProperty("step", "start");
  });

  test("continue never goes to After submit's page nor reports success; the finish does", async () => {
    answerInTurn(continueWith(continuation), signupSubscribed);
    const onStateChange = vi.fn();
    const { container } = render(
      <Signup
        action="page"
        actionPage="/thanks"
        onStateChange={onStateChange}
      />
    );
    fillStepOne(container);
    submit(container);
    await settle();
    expect(navigateTo).not.toHaveBeenCalled();
    expect(onStateChange).not.toHaveBeenCalledWith(
      "success",
      expect.anything()
    );
    fillStepTwo(container);
    submit(container);
    await settle();
    expect(navigateTo).toHaveBeenCalledWith("/thanks");
  });

  test("on a CRM form, two steps show Unavailable and post nothing", async () => {
    const fetchMock = answerInTurn();
    const onStateChange = vi.fn();
    const { container } = render(
      <Signup record={newsletterId} onStateChange={onStateChange} />
    );
    await settle();
    expect(onStateChange).toHaveBeenCalledWith(
      "unavailable",
      expect.any(String)
    );
    fill(container, "email", "ada@example.org");
    submit(container);
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("a two-step Signup Form in the builder", () => {
  test.each(["canvas", "preview"] as const)(
    "the %s never posts",
    async (renderer) => {
      const fetchMock = answerInTurn();
      const { container } = render(<Signup renderer={renderer} />);
      fillStepOne(container);
      submit(container);
      await settle();
      submit(container);
      await settle();
      expect(fetchMock).not.toHaveBeenCalled();
    }
  );

  test("in the preview Next shows step 2 without posting", async () => {
    answerInTurn();
    const { container } = render(<Signup renderer="preview" />);
    fillStepOne(container);
    submit(container);
    await settle();
    expect(isShown(container, 2)).toBe(true);
  });

  test("the canvas follows the step prop, and renders both buttons", () => {
    const { container, rerender } = render(
      <Signup renderer="canvas" step={1} />
    );
    expect(isShown(container, 1)).toBe(true);
    expect(formOf(container).querySelectorAll("button")).toHaveLength(2);
    rerender(<Signup renderer="canvas" step={2} />);
    expect(isShown(container, 2)).toBe(true);
    expect(isShown(container, 1)).toBe(false);
  });

  const check = (container: HTMLElement) =>
    container.querySelector("[data-organizeos-canvas-check]")?.textContent ??
    "";

  test("a complete two-step form draws no line", () => {
    const { container } = render(<Signup renderer="canvas" />);
    expect(check(container)).toBe("");
  });

  test("each two-step line", () => {
    const { container } = render(
      <Signup
        renderer="canvas"
        record={newsletterId}
        stepOne={<TestField name="first_name" label="First name" />}
        stepTwo={
          <>
            <TestField name="email" label="Email" />
            <SubmitButton>Sign up</SubmitButton>
            <FormStep step={1}>
              <TestField name="phone" label="Phone" />
            </FormStep>
          </>
        }
        outside={<TestField name="last_name" label="Last name" />}
      />
    );
    const text = check(container);
    expect(text).toContain("Two steps need a form made for this site.");
    expect(text).toContain("Email must be on step 1.");
    expect(text).toContain("Each step needs its own Submit Button.");
    expect(text).toContain("A Form Step sits inside another Form Step.");
    expect(text).toContain("A Field sits outside both steps.");
  });

  test("Add a Field for email: with none on either step, and not for one on the hidden step", () => {
    const { container, rerender } = render(
      <Signup
        renderer="canvas"
        stepOne={
          <>
            <TestField name="first_name" label="First name" />
            <SubmitButton>Next</SubmitButton>
          </>
        }
      />
    );
    expect(check(container)).toContain("Add a Field for email");
    rerender(<Signup renderer="canvas" step={2} />);
    expect(check(container)).not.toContain("Add a Field for email");
  });

  test("a Field outside both steps keeps its input enabled, on either step", async () => {
    answerInTurn(continueWith(continuation));
    const { container } = render(
      <Signup
        stepOne={
          <>
            <TestField name="email" label="Email" />
            <SubmitButton>Next</SubmitButton>
          </>
        }
        outside={<TestField name="first_name" label="First name" />}
      />
    );
    expect(inputNamed(container, "first_name")?.disabled).toBe(false);
    fill(container, "email", "ada@example.org");
    submit(container);
    await settle();
    expect(isShown(container, 2)).toBe(true);
    expect(inputNamed(container, "first_name")?.disabled).toBe(false);
  });
});

describe("a two-step Join Form", () => {
  test("the start sends no password and needs the rendered Terms line; the finish posts with it hidden", async () => {
    window.history.replaceState(null, "", "/get-involved/join?r=Code234567");
    const fetchMock = answerInTurn(memberContinue, memberCheckEmail);
    const onStateChange = vi.fn();
    const { container } = render(<Join onStateChange={onStateChange} />);
    fill(container, "name", "Ada Lovelace");
    fill(container, "email", "ada@example.org");
    submit(container);
    await settle();
    expect(fetchMock.mock.calls[0][0]).toBe(
      "/api/public/site/v1/member-signups"
    );
    expect(JSON.stringify(bodies(fetchMock)[0])).toBe(
      JSON.stringify(memberStart)
    );
    expect(isShown(container, 2)).toBe(true);
    expect(document.activeElement).toBe(inputNamed(container, "phone"));
    fill(container, "phone", "5551234567");
    fill(container, local, "Local 42");
    fill(container, "password", "A-good-passw0rd");
    submit(container);
    await settle();
    expect(JSON.stringify(bodies(fetchMock)[1])).toBe(
      JSON.stringify({
        ...memberFinish,
        continuation: memberContinue.body.continuation,
      })
    );
    expect(onStateChange.mock.calls.at(-1)?.[0]).toBe("confirm-email");
  });

  test("with the Terms line on step 2, the start shows Unavailable", async () => {
    const fetchMock = answerInTurn();
    const onStateChange = vi.fn();
    const { container } = render(
      <Join termsOnStepTwo onStateChange={onStateChange} />
    );
    fill(container, "name", "Ada Lovelace");
    fill(container, "email", "ada@example.org");
    submit(container);
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(onStateChange.mock.calls.at(-1)?.[0]).toBe("unavailable");
  });

  test("invalid_password shows step 2 with the Password marked", async () => {
    answerInTurn(memberContinue, memberInvalidPassword);
    const { container } = render(<Join />);
    fill(container, "name", "Ada Lovelace");
    fill(container, "email", "ada@example.org");
    submit(container);
    await settle();
    fill(container, local, "Local 42");
    fill(container, "password", "short");
    submit(container);
    await settle();
    expect(isShown(container, 2)).toBe(true);
    const password = inputNamed(container, "password");
    expect(password?.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(password);
  });

  test("the start's errors use the family's map: invite_only shows Invite only and stays", async () => {
    answerInTurn(memberInviteOnly);
    const onStateChange = vi.fn();
    const { container } = render(
      <Join action="page" actionPage="/welcome" onStateChange={onStateChange} />
    );
    fill(container, "name", "Ada Lovelace");
    fill(container, "email", "ada@example.org");
    submit(container);
    await settle();
    expect(onStateChange.mock.calls.at(-1)?.[0]).toBe("invite-only");
    expect(isShown(container, 1)).toBe(true);
    expect(navigateTo).not.toHaveBeenCalled();
  });

  test("continue never goes to After submit's page", async () => {
    answerInTurn(memberContinue);
    const { container } = render(<Join action="page" actionPage="/welcome" />);
    fill(container, "name", "Ada Lovelace");
    fill(container, "email", "ada@example.org");
    submit(container);
    await settle();
    expect(navigateTo).not.toHaveBeenCalled();
  });

  test("its canvas lines: Terms on step 1, Password on step 2", () => {
    const { container } = render(
      <Sdk renderer="canvas">
        <JoinForm
          record={twoStepMembershipId}
          siteForm="membership"
          data={forms}
        >
          <FormStep step={1}>
            <TestField name="name" label="Full name" />
            <TestField name="email" label="Email" />
            <PasswordField>
              <FieldLabel>Password</FieldLabel>
              <FieldInput />
            </PasswordField>
            <SubmitButton>Next</SubmitButton>
          </FormStep>
          <FormStep step={2}>
            <TermsLine />
            <SubmitButton>Join</SubmitButton>
          </FormStep>
        </JoinForm>
      </Sdk>
    );
    const text =
      container.querySelector("[data-organizeos-canvas-check]")?.textContent ??
      "";
    expect(text).toContain("The Terms line must be on step 1.");
    expect(text).toContain("The Password Field must be on step 2.");
  });
});
