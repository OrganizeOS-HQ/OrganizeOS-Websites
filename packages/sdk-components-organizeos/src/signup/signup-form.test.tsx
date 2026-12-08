/**
 * @vitest-environment jsdom
 */
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { ReactSdkContext } from "@webstudio-is/react-sdk/runtime";
import forms from "../__fixtures__/forms.json";
import requestCheckbox from "../__fixtures__/signups/request-checkbox.json";
import requestContactForm from "../__fixtures__/signups/request-contact-form.json";
import requestForm from "../__fixtures__/signups/request-form.json";
import requestOrgDefaults from "../__fixtures__/signups/request-org-defaults.json";
import requestShareCode from "../__fixtures__/signups/request-share-code.json";
import responseConfirmEmail from "../__fixtures__/signups/response-confirm-email.json";
import responseInvalidField from "../__fixtures__/signups/response-invalid-field.json";
import responseInvalidRequest from "../__fixtures__/signups/response-invalid-request.json";
import responseNotFound from "../__fixtures__/signups/response-not-found.json";
import responseRateLimited from "../__fixtures__/signups/response-rate-limited.json";
import responseReceived from "../__fixtures__/signups/response-received.json";
import responseSubscribed from "../__fixtures__/signups/response-subscribed.json";
import responseUnavailable from "../__fixtures__/signups/response-unavailable.json";
import { navigateTo } from "../form/navigate";
import type { Renderer } from "../form/submit";
import { Field, FieldInput, FieldLabel, FieldMessage } from "./field";
import { SignupForm } from "./signup-form";
import type { SignupFormState } from "./states";
import { SubmitButton } from "./submit-button";

vi.mock("../form/navigate", () => ({ navigateTo: vi.fn(() => true) }));

const newsletterId = requestForm.form_id;
const contactFormId = requestContactForm.form_id;
const membershipFormId = "c4e8a1f2-7d3b-4a96-b5e0-9f1d2c6a8b47";
const missingFormId = "00000000-0000-4000-8000-000000000000";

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

/** One Field with its three parts, labelled with the designer's text. */
const TestField = ({
  name,
  label,
  hint,
}: {
  name: string;
  label: string;
  hint?: string;
}) => (
  <Field field={name}>
    <FieldLabel>{label}</FieldLabel>
    <FieldInput />
    <FieldMessage>{hint}</FieldMessage>
  </Field>
);

type BlockOptions = {
  renderer?: Renderer;
  record?: string;
  data?: unknown;
  state?: SignupFormState;
  action?: "state" | "page";
  actionPage?: string;
  onStateChange?: (state: SignupFormState, message: string) => void;
  fields?: Array<[name: string, label: string]>;
  submit?: boolean;
};

const Block = (options: BlockOptions) => {
  const {
    renderer,
    record,
    state,
    action,
    actionPage,
    onStateChange,
    fields = [
      ["email", "Email"],
      ["first_name", "First name"],
    ],
    submit = true,
  } = options;
  // the Forms fixture unless a test passes data, undefined included
  const data = "data" in options ? options.data : forms;
  return (
    <Sdk renderer={renderer}>
      <SignupForm
        record={record}
        data={data}
        state={state}
        action={action}
        actionPage={actionPage}
        onStateChange={onStateChange}
      >
        {fields.map(([name, label]) => (
          <TestField key={name} name={name} label={label} />
        ))}
        {submit && <SubmitButton>Sign up</SubmitButton>}
      </SignupForm>
    </Sdk>
  );
};

const getForm = (container: HTMLElement) => {
  const form = container.querySelector("form");
  if (form === null) {
    throw new Error("no form rendered");
  }
  return form;
};

const getCanvasCheck = (container: HTMLElement) =>
  container.querySelector("[data-organizeos-canvas-check]");

const fill = (label: string, value: string) => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};

type ResponseFixture = { status: number; body: unknown };

const stubFetch = (respond: () => Promise<Response>) => {
  const fetchMock = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) =>
    respond()
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

const answerWith = (fixture: ResponseFixture) =>
  stubFetch(async () =>
    Response.json(fixture.body, { status: fixture.status })
  );

/** The parsed body of the one request sent, after checking how it was sent. */
const sentBody = (fetchMock: ReturnType<typeof stubFetch>) => {
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [input, init] = fetchMock.mock.calls[0];
  expect(input).toBe("/api/public/site/v1/signups");
  expect(init?.method).toBe("POST");
  expect(init?.headers).toEqual({ "Content-Type": "application/json" });
  expect(init?.credentials).toBe("same-origin");
  return JSON.parse(String(init?.body));
};

beforeEach(() => {
  window.history.replaceState(null, "", "/");
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.mocked(navigateTo).mockClear();
});

describe("parts", () => {
  test("register with their root: the canvas check follows them as they come and go", () => {
    const { container, rerender } = render(
      <Block renderer="canvas" submit={false} />
    );
    expect(getCanvasCheck(container)?.textContent).toContain(
      "Add a Submit Button."
    );
    rerender(<Block renderer="canvas" />);
    expect(getCanvasCheck(container)).toBeNull();
    rerender(
      <Block renderer="canvas" fields={[["first_name", "First name"]]} />
    );
    expect(getCanvasCheck(container)?.textContent).toContain(
      "Add a Field for email"
    );
  });

  test("a Field wires its label, input and message together", () => {
    render(
      <Sdk renderer={undefined}>
        <SignupForm data={forms}>
          <TestField name="email" label="Email" hint="We never share it." />
        </SignupForm>
      </Sdk>
    );
    const input = screen.getByLabelText("Email");
    const message = screen.getByText("We never share it.");
    expect(input.getAttribute("name")).toBe("email");
    expect(input.getAttribute("type")).toBe("email");
    expect(input.getAttribute("autocomplete")).toBe("email");
    expect(input.hasAttribute("required")).toBe(true);
    expect(input.getAttribute("aria-describedby")).toBe(message.id);
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    expect(input.hasAttribute("data-invalid")).toBe(false);
    expect(message.hidden).toBe(false);
  });

  test("a Field Message with no hint and no error is hidden", () => {
    render(
      <Sdk renderer={undefined}>
        <SignupForm data={forms}>
          <TestField name="email" label="Email" />
        </SignupForm>
      </Sdk>
    );
    const input = screen.getByLabelText("Email");
    const message = document.getElementById(
      input.getAttribute("aria-describedby") ?? ""
    );
    expect(message?.hidden).toBe(true);
  });

  test("a Field Input renders the element its field's type calls for", () => {
    render(
      <Sdk renderer={undefined}>
        <SignupForm record={contactFormId} data={forms}>
          <TestField name="name" label="Name" />
          <TestField name="topic" label="Topic" />
          <TestField name="message" label="Message" />
        </SignupForm>
        <SignupForm record={newsletterId} data={forms}>
          <TestField name="first_name" label="First name" />
          <TestField name="volunteer_interest" label="I want to volunteer" />
        </SignupForm>
        <SignupForm data={forms}>
          <TestField name="phone" label="Phone" />
        </SignupForm>
      </Sdk>
    );
    const name = screen.getByLabelText("Name");
    expect(name.getAttribute("type")).toBe("text");
    expect(name.getAttribute("autocomplete")).toBe("name");
    expect(name.hasAttribute("required")).toBe(true);
    const topic = screen.getByLabelText("Topic");
    expect(topic.tagName).toBe("SELECT");
    expect(topic.hasAttribute("required")).toBe(false);
    expect(
      Array.from(topic.querySelectorAll("option"), (option) => option.value)
    ).toEqual(["", "Press", "Volunteering", "Other"]);
    expect(screen.getByLabelText("Message").tagName).toBe("TEXTAREA");
    expect(
      screen.getByLabelText("First name").getAttribute("autocomplete")
    ).toBe("given-name");
    expect(
      screen.getByLabelText("I want to volunteer").getAttribute("type")
    ).toBe("checkbox");
    const phone = screen.getByLabelText("Phone");
    expect(phone.getAttribute("type")).toBe("tel");
    expect(phone.getAttribute("autocomplete")).toBe("tel");
  });

  test("a typed value stops at the platform's 2000 characters, or at the designer's shorter maxLength", () => {
    render(
      <Sdk renderer={undefined}>
        <SignupForm record={contactFormId} data={forms}>
          <TestField name="name" label="Name" />
          <TestField name="email" label="Email" />
          <TestField name="topic" label="Topic" />
          <TestField name="message" label="Message" />
        </SignupForm>
        <SignupForm record={newsletterId} data={forms}>
          <TestField name="volunteer_interest" label="I want to volunteer" />
        </SignupForm>
        <SignupForm data={forms}>
          <TestField name="phone" label="Phone" />
          <Field field="first_name">
            <FieldLabel>First name</FieldLabel>
            <FieldInput maxLength={50} />
          </Field>
          <Field field="last_name">
            <FieldLabel>Last name</FieldLabel>
            <FieldInput maxLength={5000} />
          </Field>
        </SignupForm>
      </Sdk>
    );
    // text, email, textarea, tel, and a designer's longer maxLength
    for (const label of ["Name", "Email", "Message", "Phone", "Last name"]) {
      expect(screen.getByLabelText(label).getAttribute("maxlength")).toBe(
        "2000"
      );
    }
    expect(screen.getByLabelText("First name").getAttribute("maxlength")).toBe(
      "50"
    );
    // a select's and a checkbox's values are the form's own
    for (const label of ["Topic", "I want to volunteer"]) {
      expect(screen.getByLabelText(label).hasAttribute("maxlength")).toBe(
        false
      );
    }
  });

  test("the root renders a native-validating form with a hidden honeypot outside the designer's content", () => {
    const { container } = render(<Block />);
    const form = getForm(container);
    expect(form.hasAttribute("novalidate")).toBe(false);
    expect(form.getAttribute("method")).toBe("post");
    const honeypot = form.lastElementChild;
    expect(honeypot?.getAttribute("name")).toBe("website");
    expect(honeypot?.getAttribute("tabindex")).toBe("-1");
    expect(honeypot?.getAttribute("autocomplete")).toBe("off");
    expect(honeypot?.getAttribute("aria-hidden")).toBe("true");
  });

  test("carries the code on a link a designer put inside the form", () => {
    window.history.replaceState(null, "", "/get-involved?r=Code234567");
    render(
      <Sdk renderer={undefined}>
        <SignupForm data={forms}>
          <TestField name="email" label="Email" />
          <a href="/donate/spring-drive">Give instead</a>
          <a href="/privacy">Privacy</a>
        </SignupForm>
      </Sdk>
    );
    fireEvent.click(screen.getByRole("link", { name: "Give instead" }));
    expect(navigateTo).toHaveBeenCalledTimes(1);
    expect(navigateTo).toHaveBeenCalledWith(
      `${window.location.origin}/donate/spring-drive?r=Code234567`
    );
    // a link to one of the site's own pages carries nothing
    const privacy = screen.getByRole("link", { name: "Privacy" });
    privacy.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(privacy);
    expect(privacy.getAttribute("href")).toBe("/privacy");
    expect(navigateTo).toHaveBeenCalledTimes(1);
  });
});

const smsConsentLabel = "Text me updates. Reply STOP to opt out.";

/** A form with the postal fields and the SMS opt-in, as `GET /v1/forms` gives them. */
const formsWithConsent = (
  consentLabel = smsConsentLabel,
  consentRequired = false
) => ({
  data: [
    {
      id: "form-sms",
      kind: "newsletter",
      fields: [
        { name: "email", label: "Email", type: "email", required: true },
        { name: "first_name", label: "First name", type: "text" },
        { name: "last_name", label: "Last name", type: "text" },
        { name: "phone", label: "Phone", type: "phone" },
        { name: "postal_code", label: "Postal code", type: "text" },
        { name: "zip", label: "ZIP", type: "text" },
        { name: "ward", label: "Ward", type: "text" },
        {
          name: "sms_opt_in",
          label: consentLabel,
          type: "checkbox",
          consent: "sms",
          consent_version: "v1",
          ...(consentRequired ? { required: true } : {}),
        },
      ],
    },
  ],
});

describe("a Field and its form", () => {
  test("autocomplete comes from the field's name, and a custom name gets none", () => {
    render(
      <Sdk renderer={undefined}>
        <SignupForm record="form-sms" data={formsWithConsent()}>
          <TestField name="email" label="Email" />
          <TestField name="first_name" label="First name" />
          <TestField name="last_name" label="Last name" />
          <TestField name="phone" label="Phone" />
          <TestField name="postal_code" label="Postal code" />
          <TestField name="zip" label="ZIP" />
          <TestField name="ward" label="Ward" />
        </SignupForm>
      </Sdk>
    );
    const autoComplete = (label: string) =>
      screen.getByLabelText(label).getAttribute("autocomplete");
    expect(autoComplete("Email")).toBe("email");
    expect(autoComplete("First name")).toBe("given-name");
    expect(autoComplete("Last name")).toBe("family-name");
    expect(autoComplete("Phone")).toBe("tel");
    expect(autoComplete("Postal code")).toBe("postal-code");
    expect(autoComplete("ZIP")).toBe("postal-code");
    expect(autoComplete("Ward")).toBeNull();
  });

  test("the designer's autocomplete applies only where the field gives none", () => {
    render(
      <Sdk renderer={undefined}>
        <SignupForm record="form-sms" data={formsWithConsent()}>
          <Field field="zip">
            <FieldLabel>ZIP</FieldLabel>
            <FieldInput autoComplete="off" />
          </Field>
          <Field field="ward">
            <FieldLabel>Ward</FieldLabel>
            <FieldInput autoComplete="address-level3" />
          </Field>
        </SignupForm>
      </Sdk>
    );
    expect(screen.getByLabelText("ZIP").getAttribute("autocomplete")).toBe(
      "postal-code"
    );
    expect(screen.getByLabelText("Ward").getAttribute("autocomplete")).toBe(
      "address-level3"
    );
  });

  test("a consent Field's label is the form's wording, whatever its children say", () => {
    const ConsentBlock = ({ label }: { label?: string }) => (
      <Sdk renderer={undefined}>
        <SignupForm record="form-sms" data={formsWithConsent(label)}>
          <TestField name="email" label="Email" />
          <TestField name="phone" label="Phone" />
          <Field field="sms_opt_in">
            <FieldInput />
            <FieldLabel>Copied wording</FieldLabel>
          </Field>
        </SignupForm>
      </Sdk>
    );
    const { container, rerender } = render(<ConsentBlock />);
    const checkbox = screen.getByLabelText(smsConsentLabel);
    expect(checkbox.getAttribute("type")).toBe("checkbox");
    expect(container.textContent).not.toContain("Copied wording");
    rerender(<ConsentBlock label="Send me texts." />);
    expect(screen.getByLabelText("Send me texts.")).toBe(checkbox);
    expect(container.textContent).not.toContain(smsConsentLabel);
  });

  test("a Field Label of a field with no consent keeps the designer's text", () => {
    render(
      <Sdk renderer={undefined}>
        <SignupForm record="form-sms" data={formsWithConsent()}>
          <TestField name="ward" label="Your ward" />
        </SignupForm>
      </Sdk>
    );
    expect(screen.getByLabelText("Your ward").getAttribute("name")).toBe(
      "ward"
    );
  });

  test("a Field the form lacks renders nothing on a published page and in the preview", () => {
    for (const renderer of [undefined, "preview"] as const) {
      const { container } = render(
        <Block
          renderer={renderer}
          fields={[
            ["email", "Email"],
            ["favorite_color", "Favorite color"],
          ]}
        />
      );
      expect(screen.getByLabelText("Email")).toBeDefined();
      expect(screen.queryByLabelText("Favorite color")).toBeNull();
      expect(container.textContent).not.toContain("Favorite color");
      cleanup();
    }
  });

  test("a Field the form lacks renders on the canvas", () => {
    render(
      <Block
        renderer="canvas"
        fields={[
          ["email", "Email"],
          ["favorite_color", "Favorite color"],
        ]}
      />
    );
    expect(screen.getByLabelText("Favorite color")).toBeDefined();
  });

  test("a Field renders as today while its form is unknown", () => {
    for (const data of [undefined, {}]) {
      render(
        <Block
          record={newsletterId}
          data={data}
          fields={[["favorite_color", "Favorite color"]]}
        />
      );
      expect(screen.getByLabelText("Favorite color")).toBeDefined();
      cleanup();
    }
  });

  test("a Field outside any root renders", () => {
    render(
      <Sdk renderer={undefined}>
        <TestField name="favorite_color" label="Favorite color" />
      </Sdk>
    );
    expect(screen.getByLabelText("Favorite color")).toBeDefined();
  });
});

describe("request body", () => {
  /** The newsletter form of request-form.json, filled in as it is there. */
  const submitNewsletter = (fetchMock: ReturnType<typeof stubFetch>) => {
    const view = render(
      <Block
        record={newsletterId}
        fields={[
          ["email", "Email"],
          ["first_name", "First name"],
          ["last_name", "Last name"],
        ]}
      />
    );
    fill("Email", "ada@example.org");
    fill("First name", "Ada");
    fill("Last name", "Lovelace");
    return {
      ...view,
      submit: async () => {
        fireEvent.submit(getForm(view.container));
        await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      },
    };
  };

  test("with a share code in the address, the body matches request-share-code.json", async () => {
    window.history.replaceState(null, "", "/get-involved?r=Code234567");
    const fetchMock = answerWith(responseSubscribed);
    await submitNewsletter(fetchMock).submit();
    expect(sentBody(fetchMock)).toEqual(requestShareCode);
  });

  test("a code that is not one leaves the key out", async () => {
    for (const search of [
      "?r=bad",
      "?r=Code23456O",
      "?ref=Code234567",
      "?r=",
      "",
    ]) {
      window.history.replaceState(null, "", `/get-involved${search}`);
      const fetchMock = answerWith(responseSubscribed);
      const { unmount, submit } = submitNewsletter(fetchMock);
      await submit();
      const body = sentBody(fetchMock);
      expect(body, search).toEqual(requestForm);
      expect("referral_code" in body, search).toBe(false);
      unmount();
    }
  });

  test("reads the code at submit: one added after rendering is sent, one removed before submitting is not", async () => {
    window.history.replaceState(null, "", "/get-involved");
    let fetchMock = answerWith(responseSubscribed);
    let view = submitNewsletter(fetchMock);
    window.history.replaceState(null, "", "/get-involved?r=Code234567");
    await view.submit();
    expect(sentBody(fetchMock)).toEqual(requestShareCode);
    view.unmount();

    fetchMock = answerWith(responseSubscribed);
    view = submitNewsletter(fetchMock);
    window.history.replaceState(null, "", "/get-involved");
    await view.submit();
    expect(sentBody(fetchMock)).toEqual(requestForm);
  });

  test("a platform that refuses the code is asked again without it", async () => {
    window.history.replaceState(null, "", "/get-involved?r=Code234567");
    const answers = [responseInvalidRequest, responseSubscribed];
    const fetchMock = stubFetch(async () => {
      const fixture = answers.shift() as ResponseFixture;
      return Response.json(fixture.body, { status: fixture.status });
    });
    const onStateChange = vi.fn();
    const { container } = render(
      <Block
        record={newsletterId}
        onStateChange={onStateChange}
        fields={[
          ["email", "Email"],
          ["first_name", "First name"],
          ["last_name", "Last name"],
        ]}
      />
    );
    fill("Email", "ada@example.org");
    fill("First name", "Ada");
    fill("Last name", "Lovelace");
    fireEvent.submit(getForm(container));
    await waitFor(() =>
      expect(onStateChange).toHaveBeenLastCalledWith("success", "Thank you.")
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [first, second] = fetchMock.mock.calls.map(([input, init]) => {
      expect(input).toBe("/api/public/site/v1/signups");
      return JSON.parse(String(init?.body));
    });
    expect(first).toEqual(requestShareCode);
    expect(second).toEqual(requestForm);
    expect(second).not.toHaveProperty("referral_code");
    // submitting, then success: the refusal never showed
    expect(onStateChange.mock.calls.map(([state]) => state)).toEqual([
      "submitting",
      "success",
    ]);
  });

  test("a form's fields match request-form.json", async () => {
    window.history.replaceState(null, "", "/get-involved");
    const fetchMock = answerWith(responseSubscribed);
    const { container } = render(
      <Block
        record={newsletterId}
        fields={[
          ["email", "Email"],
          ["first_name", "First name"],
          ["last_name", "Last name"],
        ]}
      />
    );
    fill("Email", "ada@example.org");
    fill("First name", "Ada");
    fill("Last name", "Lovelace");
    fireEvent.submit(getForm(container));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(sentBody(fetchMock)).toEqual(requestForm);
  });

  test("the org defaults match request-org-defaults.json, with no form_id", async () => {
    const fetchMock = answerWith(responseSubscribed);
    const { container } = render(<Block />);
    fill("Email", "ada@example.org");
    fill("First name", "Ada");
    fireEvent.submit(getForm(container));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const body = sentBody(fetchMock);
    expect(body).toEqual(requestOrgDefaults);
    expect("form_id" in body).toBe(false);
  });

  test('checkboxes match request-checkbox.json: "true" when checked, "" when not', async () => {
    window.history.replaceState(null, "", "/get-involved");
    const fetchMock = answerWith(responseSubscribed);
    const { container } = render(
      <Block
        record={newsletterId}
        fields={[
          ["email", "Email"],
          ["volunteer_interest", "I want to volunteer"],
          ["newsletter_weekly", "Send me the weekly roundup"],
        ]}
      />
    );
    fill("Email", "ada@example.org");
    fireEvent.click(screen.getByLabelText("I want to volunteer"));
    fireEvent.submit(getForm(container));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(sentBody(fetchMock)).toEqual(requestCheckbox);
  });

  test("a contact form, with a textarea, matches request-contact-form.json", async () => {
    window.history.replaceState(null, "", "/contact");
    const fetchMock = answerWith(responseReceived);
    const { container } = render(
      <Block
        record={contactFormId}
        fields={[
          ["name", "Name"],
          ["email", "Email"],
          ["message", "Message"],
        ]}
      />
    );
    fill("Name", "Ada Lovelace");
    fill("Email", "ada@example.org");
    fill("Message", "Can we table at your next meeting?");
    fireEvent.submit(getForm(container));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(sentBody(fetchMock)).toEqual(requestContactForm);
  });

  test("sends the honeypot's value, and nothing a Field names that the form lacks", async () => {
    const fetchMock = answerWith(responseSubscribed);
    const { container } = render(
      <Block
        fields={[
          ["email", "Email"],
          ["favorite_color", "Favorite color"],
        ]}
      />
    );
    fill("Email", "ada@example.org");
    // a Field the form lacks is not rendered on a published page at all
    expect(screen.queryByLabelText("Favorite color")).toBeNull();
    const honeypot = getForm(container).querySelector('[name="website"]');
    if (honeypot === null) {
      throw new Error("no honeypot");
    }
    fireEvent.change(honeypot, { target: { value: "https://spam.example" } });
    fireEvent.submit(getForm(container));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(sentBody(fetchMock)).toEqual({
      fields: { email: "ada@example.org" },
      page_path: "/",
      website: "https://spam.example",
    });
  });
});

describe("states", () => {
  const submitWith = async (
    fixture: ResponseFixture,
    options?: BlockOptions
  ) => {
    const fetchMock = answerWith(fixture);
    const onStateChange = vi.fn();
    const view = render(<Block {...options} onStateChange={onStateChange} />);
    fill("Email", "ada@example.org");
    fireEvent.submit(getForm(view.container));
    await waitFor(() => expect(onStateChange).toHaveBeenCalledTimes(2));
    expect(onStateChange.mock.calls[0]).toEqual(["submitting", ""]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    return { ...view, onStateChange };
  };

  test.each([
    ["subscribed", "success", responseSubscribed],
    ["received", "success", responseReceived],
    ["confirm_email", "confirm-email", responseConfirmEmail],
    ["invalid_field", "error", responseInvalidField],
    ["invalid_request", "error", responseInvalidRequest],
    ["not_found", "error", responseNotFound],
    ["rate_limited", "error", responseRateLimited],
    ["unavailable", "error", responseUnavailable],
  ])("%s lands in %s", async (code, expected, fixture) => {
    const { container, onStateChange } = await submitWith(fixture);
    const [state, message] = onStateChange.mock.calls[1];
    expect(state).toBe(expected);
    // the platform's words never reach the visitor
    expect(message).not.toContain(code);
    expect(container.textContent).not.toContain(code);
  });

  test("an outcome this build does not know lands in success", async () => {
    const { onStateChange } = await submitWith({
      status: 200,
      body: { outcome: "added_to_waitlist" },
    });
    expect(onStateChange.mock.calls[1][0]).toBe("success");
  });

  test("an error this build does not know lands in error", async () => {
    const { onStateChange } = await submitWith({
      status: 418,
      body: { error: "teapot" },
    });
    expect(onStateChange.mock.calls[1][0]).toBe("error");
  });

  test("an answer that is not JSON, or a network failure, lands in error", async () => {
    stubFetch(
      async () => new Response("<html>Not found</html>", { status: 404 })
    );
    const onStateChange = vi.fn();
    const { container } = render(<Block onStateChange={onStateChange} />);
    fill("Email", "ada@example.org");
    fireEvent.submit(getForm(container));
    await waitFor(() =>
      expect(onStateChange).toHaveBeenLastCalledWith(
        "error",
        expect.any(String)
      )
    );
    cleanup();

    stubFetch(async () => {
      throw new TypeError("Failed to fetch");
    });
    const onStateChangeOffline = vi.fn();
    const offline = render(<Block onStateChange={onStateChangeOffline} />);
    fill("Email", "ada@example.org");
    fireEvent.submit(getForm(offline.container));
    await waitFor(() =>
      expect(onStateChangeOffline).toHaveBeenLastCalledWith(
        "error",
        expect.any(String)
      )
    );
  });

  test("invalid_field shows a generic message in that field's Field Message", async () => {
    await submitWith(responseInvalidField);
    const email = screen.getByLabelText("Email");
    const firstName = screen.getByLabelText("First name");
    expect(email.getAttribute("aria-invalid")).toBe("true");
    expect(email.hasAttribute("data-invalid")).toBe(true);
    expect(firstName.hasAttribute("aria-invalid")).toBe(false);
    const messageId = email.getAttribute("aria-describedby") ?? "";
    const message = document.getElementById(messageId);
    expect(message?.textContent).toBe("Enter a valid email address.");
    expect(message?.hasAttribute("data-invalid")).toBe(true);
    expect(message?.hidden).toBe(false);
  });

  test("the Submit Button is disabled with data-state while submitting", async () => {
    let answer: (response: Response) => void = () => {};
    stubFetch(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        })
    );
    const onStateChange = vi.fn();
    const { container } = render(<Block onStateChange={onStateChange} />);
    fill("Email", "ada@example.org");
    const button = screen.getByRole("button", { name: "Sign up" });
    expect(button.hasAttribute("disabled")).toBe(false);
    fireEvent.submit(getForm(container));
    await waitFor(() =>
      expect(button.getAttribute("data-state")).toBe("submitting")
    );
    expect(button.hasAttribute("disabled")).toBe(true);
    expect(onStateChange).toHaveBeenLastCalledWith("submitting", "");
    // a second submit while one is pending sends nothing
    fireEvent.submit(getForm(container));
    answer(Response.json(responseSubscribed.body));
    await waitFor(() =>
      expect(onStateChange).toHaveBeenLastCalledWith(
        "success",
        expect.any(String)
      )
    );
    expect(button.hasAttribute("disabled")).toBe(false);
    expect(button.hasAttribute("data-state")).toBe(false);
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
  });

  test("with action page, success goes to the page", async () => {
    await submitWith(responseSubscribed, {
      action: "page",
      actionPage: "/thanks",
    });
    expect(navigateTo).toHaveBeenCalledWith("/thanks");
  });

  test("with action page, check-your-email stays on the state", async () => {
    await submitWith(responseConfirmEmail, {
      action: "page",
      actionPage: "/thanks",
    });
    expect(navigateTo).not.toHaveBeenCalled();
  });

  test("with action state, success stays on the state", async () => {
    await submitWith(responseSubscribed, { actionPage: "/thanks" });
    expect(navigateTo).not.toHaveBeenCalled();
  });
});

describe("the builder never posts", () => {
  test.each(["canvas", "preview"] as const)(
    "no fetch on the %s",
    async (renderer) => {
      const fetchMock = answerWith(responseSubscribed);
      const onStateChange = vi.fn();
      const { container } = render(
        <Block renderer={renderer} onStateChange={onStateChange} />
      );
      fill("Email", "ada@example.org");
      fireEvent.submit(getForm(container));
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(fetchMock).not.toHaveBeenCalled();
      expect(onStateChange).not.toHaveBeenCalled();
    }
  );
});

describe("unavailable", () => {
  test.each([
    ["the record is missing from data", { record: missingFormId }],
    ["the record is a membership form", { record: membershipFormId }],
    [
      "a record is set and data is undefined",
      { record: newsletterId, data: undefined },
    ],
    ["a record is set and data is null", { record: newsletterId, data: null }],
    [
      "a record is set and data is malformed",
      { record: newsletterId, data: { data: "forms" } },
    ],
  ])(
    "when %s: reported on a published site, and nothing posts",
    async (_case, options) => {
      const fetchMock = answerWith(responseSubscribed);
      const onStateChange = vi.fn();
      const { container } = render(
        <Block {...options} onStateChange={onStateChange} />
      );
      await waitFor(() =>
        expect(onStateChange).toHaveBeenCalledWith(
          "unavailable",
          expect.any(String)
        )
      );
      fireEvent.submit(getForm(container));
      expect(fetchMock).not.toHaveBeenCalled();
    }
  );

  test.each([
    ["no Field", false],
    ["a Field with no Field Input", true],
  ])(
    "when a field the form requires has %s: reported at submit on a published site, and nothing posts",
    async (_case, withField) => {
      const fetchMock = answerWith(responseReceived);
      const onStateChange = vi.fn();
      const { container } = render(
        <Sdk renderer={undefined}>
          <SignupForm
            record={contactFormId}
            data={forms}
            onStateChange={onStateChange}
          >
            <TestField name="name" label="Name" />
            <TestField name="email" label="Email" />
            {withField && (
              <Field field="message">
                <FieldLabel>Message</FieldLabel>
                <FieldMessage />
              </Field>
            )}
            <SubmitButton>Send</SubmitButton>
          </SignupForm>
        </Sdk>
      );
      fill("Name", "Ada Lovelace");
      fill("Email", "ada@example.org");
      expect(onStateChange).not.toHaveBeenCalled();
      fireEvent.submit(getForm(container));
      await waitFor(() =>
        expect(onStateChange).toHaveBeenCalledWith(
          "unavailable",
          "This form is not available right now."
        )
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(fetchMock).not.toHaveBeenCalled();
      expect(onStateChange).toHaveBeenCalledTimes(1);
    }
  );

  test.each([
    ["undefined", undefined],
    ["malformed", { data: "forms" }],
  ])(
    "with no record, %s data is ignored: the org defaults render and submit",
    async (_case, data) => {
      const fetchMock = answerWith(responseSubscribed);
      const onStateChange = vi.fn();
      const { container } = render(
        <Block data={data} onStateChange={onStateChange} />
      );
      const email = screen.getByLabelText("Email");
      expect(email.getAttribute("type")).toBe("email");
      expect(email.hasAttribute("required")).toBe(true);
      fill("Email", "ada@example.org");
      fill("First name", "Ada");
      fireEvent.submit(getForm(container));
      await waitFor(() =>
        expect(onStateChange).toHaveBeenLastCalledWith(
          "success",
          expect.any(String)
        )
      );
      expect(sentBody(fetchMock)).toEqual(requestOrgDefaults);
      expect(onStateChange).not.toHaveBeenCalledWith(
        "unavailable",
        expect.any(String)
      );
    }
  );

  test("the canvas warns instead, and never reports", () => {
    const onStateChange = vi.fn();
    const { container } = render(
      <Block
        renderer="canvas"
        record={missingFormId}
        onStateChange={onStateChange}
      />
    );
    expect(getCanvasCheck(container)?.textContent).toContain(
      "Its form is not available"
    );
    expect(onStateChange).not.toHaveBeenCalled();
  });

  test("a record with missing data warns on the canvas", () => {
    const { container } = render(
      <Block renderer="canvas" record={newsletterId} data={undefined} />
    );
    expect(getCanvasCheck(container)?.textContent).toContain(
      "Forms data is missing"
    );
  });

  test.each([
    ["undefined", undefined],
    ["malformed", { data: "forms" }],
  ])("with no record, %s data draws nothing on the canvas", (_case, data) => {
    const { container } = render(<Block renderer="canvas" data={data} />);
    expect(getCanvasCheck(container)).toBeNull();
  });
});

describe("a consent field marked required", () => {
  // consent is never required, whatever its definition says (isRequiredField)
  const RequiredConsentBlock = ({
    renderer,
    withConsent,
    onStateChange,
  }: {
    renderer: Renderer;
    withConsent: boolean;
    onStateChange?: (state: SignupFormState, message: string) => void;
  }) => (
    <Sdk renderer={renderer}>
      <SignupForm
        record="form-sms"
        data={formsWithConsent(undefined, true)}
        onStateChange={onStateChange}
      >
        <TestField name="email" label="Email" />
        {withConsent && (
          <Field field="sms_opt_in">
            <FieldInput />
            <FieldLabel />
          </Field>
        )}
        <SubmitButton>Sign up</SubmitButton>
      </SignupForm>
    </Sdk>
  );

  test("its checkbox is not required", () => {
    render(<RequiredConsentBlock renderer={undefined} withConsent />);
    expect(
      screen.getByLabelText(smsConsentLabel).hasAttribute("required")
    ).toBe(false);
  });

  test("the canvas check does not ask for its Field", () => {
    const { container } = render(
      <RequiredConsentBlock renderer="canvas" withConsent={false} />
    );
    expect(getCanvasCheck(container)).toBeNull();
  });

  test("a published page without its Field still submits", async () => {
    const fetchMock = answerWith(responseSubscribed);
    const onStateChange = vi.fn();
    const { container } = render(
      <RequiredConsentBlock
        renderer={undefined}
        withConsent={false}
        onStateChange={onStateChange}
      />
    );
    fill("Email", "ada@example.org");
    fireEvent.submit(getForm(container));
    await waitFor(() =>
      expect(onStateChange).toHaveBeenLastCalledWith(
        "success",
        expect.any(String)
      )
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("canvas check", () => {
  test("a complete block draws nothing", () => {
    const { container } = render(<Block renderer="canvas" />);
    expect(getCanvasCheck(container)).toBeNull();
  });

  test("no Field for email, when the defaults require it", () => {
    const { container } = render(
      <Block renderer="canvas" fields={[["first_name", "First name"]]} />
    );
    expect(getCanvasCheck(container)?.textContent).toContain(
      "Add a Field for email: the form requires it."
    );
  });

  test("no Submit Button", () => {
    const { container } = render(<Block renderer="canvas" submit={false} />);
    expect(getCanvasCheck(container)?.textContent).toContain(
      "Add a Submit Button."
    );
  });

  test("a required form field with no Field", () => {
    const { container } = render(
      <Block
        renderer="canvas"
        record={contactFormId}
        fields={[["email", "Email"]]}
      />
    );
    const text = getCanvasCheck(container)?.textContent ?? "";
    expect(text).toContain('Add a Field for "Name" (name)');
    expect(text).toContain('Add a Field for "Message" (message)');
    expect(text).not.toContain("Add a Field for email");
    // the optional select is not required
    expect(text).not.toContain("topic");
  });

  test("a Field naming a field the form does not have", () => {
    const { container } = render(
      <Block
        renderer="canvas"
        fields={[
          ["email", "Email"],
          ["favorite_color", "Favorite color"],
          ["", "Nothing"],
        ]}
      />
    );
    const text = getCanvasCheck(container)?.textContent ?? "";
    expect(text).toContain(
      'A Field is set to "favorite_color", which its form does not have.'
    );
    expect(text).toContain("A Field has no form field.");
  });

  test("a root inside another Signup Form", () => {
    // React reports the invalid nesting itself; the check is what the designer sees
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const { container } = render(
      <Sdk renderer="canvas">
        <SignupForm data={forms}>
          <TestField name="email" label="Outer email" />
          <SubmitButton>Outer</SubmitButton>
          <SignupForm data={forms}>
            <TestField name="email" label="Inner email" />
            <SubmitButton>Inner</SubmitButton>
          </SignupForm>
        </SignupForm>
      </Sdk>
    );
    const checks = container.querySelectorAll("[data-organizeos-canvas-check]");
    expect(checks).toHaveLength(1);
    expect(checks[0].textContent).toContain(
      "It sits inside another OrganizeOS form."
    );
    consoleError.mockRestore();
  });

  test("a root inside a native form", () => {
    // React reports the invalid nesting itself; the check is what the designer sees
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const { container } = render(
      <form>
        <Block renderer="canvas" />
      </form>
    );
    expect(getCanvasCheck(container)?.textContent).toContain(
      "It sits inside a Form."
    );
    consoleError.mockRestore();
  });

  test("states that hide the form's content do not report its parts", () => {
    const { container } = render(
      <Block renderer="canvas" state="success" fields={[]} submit={false} />
    );
    expect(getCanvasCheck(container)).toBeNull();
  });

  test("nothing renders on a published site or in the preview", () => {
    for (const renderer of [undefined, "preview"] as const) {
      const { container } = render(
        <Block
          renderer={renderer}
          fields={[["favorite_color", "Favorite color"]]}
          submit={false}
        />
      );
      expect(getCanvasCheck(container)).toBeNull();
      cleanup();
    }
  });

  test("the design-time submitting state styles the Submit Button but keeps it selectable", () => {
    render(<Block renderer="canvas" state="submitting" />);
    const button = screen.getByRole("button", { name: "Sign up" });
    expect(button.getAttribute("data-state")).toBe("submitting");
    expect(button.hasAttribute("disabled")).toBe(false);
  });
});

// Builder forms spec 9, "Which definition a Field renders from" (plan
// 2026-11-13-builder-forms-fork-p2, Task 5). A site form's Field carries its
// definition as props: on the canvas and in the preview they win, so a field
// added in the builder shows before its publish; on a published page the
// live definition wins and a field it lacks renders nothing. A CRM form's
// Field ignores the props everywhere.
describe("a site form's Fields", () => {
  const siteFormId = "5a9e3c71-2f4b-4d8a-b6c0-7e1f9d2a3b45";
  const numberKey = "cf_3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b";

  const SiteBlock = ({
    renderer,
    record,
    name,
    withProps = true,
  }: {
    renderer: Renderer;
    record: string;
    name: string;
    withProps?: boolean;
  }) => (
    <Sdk renderer={renderer}>
      <SignupForm record={record} data={forms}>
        <Field field="email">
          <FieldLabel>Email</FieldLabel>
          <FieldInput />
        </Field>
        <Field
          field={name}
          data-testid="site-field"
          {...(withProps ? { fieldType: "text", required: true } : {})}
        >
          <FieldLabel>Own</FieldLabel>
          <FieldInput />
        </Field>
        <SubmitButton>Sign up</SubmitButton>
      </SignupForm>
    </Sdk>
  );

  const inputOf = (container: HTMLElement, name: string) =>
    container.querySelector<HTMLInputElement>(`[name="${name}"]`);

  test.each([
    ["canvas", "first_name", true, true],
    ["preview", "first_name", true, true],
    [undefined, "first_name", false, false],
  ] as const)(
    "%s, site form, a Field with props the definition lacks: renders %s, required %s",
    (renderer, name, renders, required) => {
      const { container } = render(
        <SiteBlock renderer={renderer} record={siteFormId} name={name} />
      );
      const input = inputOf(container, name);
      expect(input !== null).toBe(renders);
      if (input !== null) {
        expect(input.required).toBe(required);
      }
    }
  );

  test("published, site form, the definition has it optional: renders and is not required", () => {
    const { container } = render(
      <SiteBlock renderer={undefined} record={siteFormId} name={numberKey} />
    );
    const input = inputOf(container, numberKey);
    expect(input).not.toBeNull();
    expect(input?.required).toBe(false);
    // the definition's type, not the props'
    expect(input?.type).toBe("number");
  });

  test("canvas, site form, a Field without props the definition lacks: renders (the shipped canvas rule)", () => {
    const { container } = render(
      <SiteBlock
        renderer="canvas"
        record={siteFormId}
        name="first_name"
        withProps={false}
      />
    );
    expect(inputOf(container, "first_name")).not.toBeNull();
    expect(inputOf(container, "first_name")?.required).toBe(false);
  });

  test("preview, site form, a Field without props the definition lacks: renders nothing", () => {
    const { container } = render(
      <SiteBlock
        renderer="preview"
        record={siteFormId}
        name="first_name"
        withProps={false}
      />
    );
    expect(inputOf(container, "first_name")).toBeNull();
  });

  test("canvas, a form not yet in the data: the shipped behaviour, props ignored", () => {
    const { container } = render(
      <SiteBlock renderer="canvas" record={missingFormId} name="first_name" />
    );
    expect(inputOf(container, "first_name")).not.toBeNull();
    expect(inputOf(container, "first_name")?.required).toBe(false);
  });

  test("canvas, CRM form, the definition lacks it: renders and is not required (props ignored)", () => {
    const { container } = render(
      <SiteBlock renderer="canvas" record={newsletterId} name="phone" />
    );
    expect(inputOf(container, "phone")).not.toBeNull();
    expect(inputOf(container, "phone")?.required).toBe(false);
  });

  test("preview, CRM form, the definition lacks it: renders nothing", () => {
    const { container } = render(
      <SiteBlock renderer="preview" record={newsletterId} name="phone" />
    );
    expect(inputOf(container, "phone")).toBeNull();
  });

  test("none of fieldType, options or required reaches the DOM", () => {
    const { getByTestId } = render(
      <Sdk renderer="canvas">
        <SignupForm record={siteFormId} data={forms}>
          <Field
            field="first_name"
            data-testid="site-field"
            fieldType="select"
            options={["North"]}
            required
          >
            <FieldInput />
          </Field>
        </SignupForm>
      </Sdk>
    );
    const names = getByTestId("site-field").getAttributeNames();
    expect(names).not.toContain("fieldtype");
    expect(names).not.toContain("options");
    expect(names).not.toContain("required");
  });

  test.each(["canvas", undefined] as const)(
    "the root's siteForm mark never reaches the DOM (%s)",
    (renderer) => {
      const { container } = render(
        <Sdk renderer={renderer}>
          <SignupForm
            record={siteFormId}
            data={forms}
            {...({ siteForm: "contact-signup" } as Record<string, unknown>)}
          >
            <Field field="email">
              <FieldInput />
            </Field>
          </SignupForm>
        </Sdk>
      );
      const form = container.querySelector("form");
      expect(form).not.toBeNull();
      expect(form?.getAttributeNames()).not.toContain("siteform");
    }
  );

  test("the canvas check of a site form names no missing or extra field", () => {
    const { container } = render(
      <SiteBlock renderer="canvas" record={siteFormId} name="first_name" />
    );
    expect(getCanvasCheck(container)).toBeNull();
  });

  test("the canvas check of a site form still asks for email and a Submit Button", () => {
    const { container } = render(
      <Sdk renderer="canvas">
        <SignupForm record={siteFormId} data={forms}>
          <Field field="first_name" fieldType="text">
            <FieldInput />
          </Field>
        </SignupForm>
      </Sdk>
    );
    const text = getCanvasCheck(container)?.textContent ?? "";
    expect(text).toContain("Add a Field for email: the form requires it.");
    expect(text).toContain("Add a Submit Button.");
  });

  test.each(["number", "date", "url"])(
    "a %s field renders an input of its type",
    (type) => {
      const key = {
        number: "cf_3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b",
        date: "cf_7b8c9d0e-1f2a-4b3c-9d4e-5f6a7b8c9d0e",
        url: "cf_a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
      }[type] as string;
      const { container } = render(
        <SiteBlock
          renderer={undefined}
          record={siteFormId}
          name={key}
          withProps={false}
        />
      );
      expect(inputOf(container, key)?.type).toBe(type);
    }
  );
});
