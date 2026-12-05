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
import requestForm from "../__fixtures__/member-signups/request-form.json";
import requestShareCode from "../__fixtures__/member-signups/request-share-code.json";
import responseCheckEmail from "../__fixtures__/member-signups/response-check-email.json";
import responseInvalidField from "../__fixtures__/member-signups/response-invalid-field.json";
import responseInvalidPassword from "../__fixtures__/member-signups/response-invalid-password.json";
import responseInvalidRequest from "../__fixtures__/member-signups/response-invalid-request.json";
import responseInviteOnly from "../__fixtures__/member-signups/response-invite-only.json";
import responseNotFound from "../__fixtures__/member-signups/response-not-found.json";
import responseRateLimited from "../__fixtures__/member-signups/response-rate-limited.json";
import responseUnavailable from "../__fixtures__/member-signups/response-unavailable.json";
import { navigateTo } from "../form/navigate";
import type { Renderer } from "../form/submit";
import { Field, FieldInput, FieldLabel, FieldMessage } from "../signup/field";
import { SubmitButton } from "../signup/submit-button";
import { JoinForm } from "./join-form";
import { PasswordField } from "./password-field";
import type { JoinFormState } from "./states";
import { TermsLine } from "./terms-line";

vi.mock("../form/navigate", () => ({ navigateTo: vi.fn(() => true) }));

const membershipId = requestForm.form_id;
const newsletterId = forms.data[0].id;
const contactFormId = forms.data[1].id;
const missingFormId = "00000000-0000-4000-8000-000000000000";
const passwordRules =
  "Use at least 8 characters, including an uppercase letter, a lowercase letter, a number and a symbol.";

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

const TestField = ({
  name,
  label,
  ...props
}: {
  name: string;
  label: string;
  fieldType?: string;
  required?: boolean;
}) => (
  <Field field={name} {...props}>
    <FieldLabel>{label}</FieldLabel>
    <FieldInput />
    <FieldMessage />
  </Field>
);

const TestPassword = ({
  inputProps = {},
}: {
  inputProps?: Record<string, unknown>;
}) => (
  <PasswordField>
    <FieldLabel>Password</FieldLabel>
    <FieldInput {...inputProps} />
    <FieldMessage />
  </PasswordField>
);

type BlockOptions = {
  renderer?: Renderer;
  record?: string;
  data?: unknown;
  state?: JoinFormState;
  action?: "state" | "page";
  actionPage?: string;
  onStateChange?: (state: JoinFormState, message: string) => void;
  email?: boolean;
  password?: boolean;
  name?: boolean;
  terms?: boolean;
  submit?: boolean;
  extra?: ReactNode;
  hideTerms?: boolean;
};

const Block = (options: BlockOptions) => {
  const {
    renderer,
    state,
    action,
    actionPage,
    onStateChange,
    email = true,
    password = true,
    name = true,
    terms = true,
    submit = true,
    extra,
    hideTerms = false,
  } = options;
  const record = "record" in options ? options.record : membershipId;
  const data = "data" in options ? options.data : forms;
  return (
    <Sdk renderer={renderer}>
      <JoinForm
        record={record}
        data={data}
        state={state}
        action={action}
        actionPage={actionPage}
        onStateChange={onStateChange}
      >
        {name && <TestField name="name" label="Full name" />}
        {email && <TestField name="email" label="Email" />}
        {password && <TestPassword />}
        {extra}
        {submit && <SubmitButton>Join</SubmitButton>}
        {terms && (
          <div style={hideTerms ? { display: "none" } : undefined}>
            <TermsLine />
          </div>
        )}
      </JoinForm>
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

const fillAll = () => {
  fill("Full name", "Ada Lovelace");
  fill("Email", "ada@example.org");
  fill("Password", "A-good-passw0rd");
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

const sentBody = (fetchMock: ReturnType<typeof stubFetch>) => {
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [input, init] = fetchMock.mock.calls[0];
  expect(input).toBe("/api/public/site/v1/member-signups");
  expect(init?.method).toBe("POST");
  expect(init?.headers).toEqual({ "Content-Type": "application/json" });
  expect(init?.credentials).toBe("same-origin");
  return { body: JSON.parse(String(init?.body)), raw: String(init?.body) };
};

// jsdom lays nothing out, so every element reports no client rects. These
// tests stand in for layout: an element is rendered unless it, or an
// ancestor, has display none.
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
  window.history.replaceState(null, "", "/get-involved/join");
  layOut();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.mocked(navigateTo).mockClear();
});

describe("request body", () => {
  test("a filled form posts once, with a body equal to request-form.json", async () => {
    const fetchMock = answerWith(responseCheckEmail);
    const { container } = render(<Block />);
    fillAll();
    fireEvent.submit(getForm(container));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const { body, raw } = sentBody(fetchMock);
    expect(body).toEqual(requestForm);
    expect(raw).toBe(JSON.stringify(requestForm));
  });

  test("with a share code, the body equals request-share-code.json", async () => {
    window.history.replaceState(null, "", "/get-involved/join?r=Code234567");
    const fetchMock = answerWith(responseCheckEmail);
    const { container } = render(<Block />);
    fillAll();
    fireEvent.submit(getForm(container));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(sentBody(fetchMock).raw).toBe(JSON.stringify(requestShareCode));
  });

  test("an invalid_request to a body with referral_code is followed by one post without it", async () => {
    window.history.replaceState(null, "", "/get-involved/join?r=Code234567");
    const answers = [responseInvalidRequest, responseCheckEmail];
    const fetchMock = stubFetch(async () => {
      const fixture = answers.shift() as ResponseFixture;
      return Response.json(fixture.body, { status: fixture.status });
    });
    const onStateChange = vi.fn();
    const { container } = render(<Block onStateChange={onStateChange} />);
    fillAll();
    fireEvent.submit(getForm(container));
    await waitFor(() =>
      expect(onStateChange).toHaveBeenLastCalledWith(
        "confirm-email",
        expect.any(String)
      )
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [first, second] = fetchMock.mock.calls.map(([input, init]) => {
      expect(input).toBe("/api/public/site/v1/member-signups");
      return JSON.parse(String(init?.body));
    });
    expect(first).toEqual(requestShareCode);
    expect(second).toEqual(requestForm);
  });

  test("the password is in the body's password and nowhere else in the request", async () => {
    const fetchMock = answerWith(responseCheckEmail);
    const { container } = render(<Block />);
    fillAll();
    fireEvent.submit(getForm(container));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const { body, raw } = sentBody(fetchMock);
    expect(body.password).toBe("A-good-passw0rd");
    expect(body.fields).not.toHaveProperty("password");
    expect(raw.split("A-good-passw0rd")).toHaveLength(2);
    const [input, init] = fetchMock.mock.calls[0];
    expect(String(input)).not.toContain("A-good-passw0rd");
    expect(JSON.stringify(init?.headers)).not.toContain("A-good-passw0rd");
  });
});

describe("answers", () => {
  const submitWith = async (
    fixture: ResponseFixture,
    options: BlockOptions = {}
  ) => {
    const fetchMock = answerWith(fixture);
    const onStateChange = vi.fn();
    const view = render(<Block {...options} onStateChange={onStateChange} />);
    fillAll();
    fireEvent.submit(getForm(view.container));
    await waitFor(() => expect(onStateChange).toHaveBeenCalledTimes(2));
    expect(onStateChange.mock.calls[0]).toEqual(["submitting", ""]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    return { ...view, onStateChange };
  };

  test.each([
    ["check_email", "confirm-email", responseCheckEmail],
    ["invite_only", "invite-only", responseInviteOnly],
    ["invalid_password", "error", responseInvalidPassword],
    ["invalid_field", "error", responseInvalidField],
    ["invalid_request", "error", responseInvalidRequest],
    ["not_found", "error", responseNotFound],
    ["rate_limited", "error", responseRateLimited],
    ["unavailable", "error", responseUnavailable],
  ])("%s lands in %s", async (code, expected, fixture) => {
    const { container, onStateChange } = await submitWith(fixture);
    const [state, message] = onStateChange.mock.calls[1];
    expect(state).toBe(expected);
    expect(typeof message).toBe("string");
    expect(message).not.toContain(code);
    expect(container.textContent).not.toContain(code);
  });

  test("each state's message", async () => {
    const confirm = await submitWith(responseCheckEmail);
    expect(confirm.onStateChange.mock.calls[1][1]).toBe(
      "Check your email to confirm."
    );
    cleanup();
    const invite = await submitWith(responseInviteOnly);
    expect(invite.onStateChange.mock.calls[1][1]).toBe(
      "This organization takes new members by invitation only."
    );
    cleanup();
    const error = await submitWith(responseNotFound);
    expect(error.onStateChange.mock.calls[1][1]).toBe(
      "Something went wrong. Please try again."
    );
  });

  test("an outcome this build does not know lands in confirm-email", async () => {
    const { onStateChange } = await submitWith({
      status: 200,
      body: { outcome: "welcome_aboard" },
    });
    expect(onStateChange.mock.calls[1][0]).toBe("confirm-email");
  });

  test("an unknown error, a non-JSON answer and a network failure land in error", async () => {
    const unknown = await submitWith({
      status: 418,
      body: { error: "teapot" },
    });
    expect(unknown.onStateChange.mock.calls[1][0]).toBe("error");
    cleanup();

    stubFetch(async () => new Response("<html>x</html>", { status: 502 }));
    const onHtml = vi.fn();
    const html = render(<Block onStateChange={onHtml} />);
    fillAll();
    fireEvent.submit(getForm(html.container));
    await waitFor(() =>
      expect(onHtml).toHaveBeenLastCalledWith("error", expect.any(String))
    );
    cleanup();

    stubFetch(async () => {
      throw new TypeError("Failed to fetch");
    });
    const onOffline = vi.fn();
    const offline = render(<Block onStateChange={onOffline} />);
    fillAll();
    fireEvent.submit(getForm(offline.container));
    await waitFor(() =>
      expect(onOffline).toHaveBeenLastCalledWith("error", expect.any(String))
    );
  });

  test("invalid_password shows the rules under the Password Field", async () => {
    await submitWith(responseInvalidPassword);
    const input = screen.getByLabelText("Password");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const message = document.getElementById(
      input.getAttribute("aria-describedby") ?? ""
    );
    expect(message?.textContent).toBe(passwordRules);
    expect(screen.getByLabelText("Email").hasAttribute("aria-invalid")).toBe(
      false
    );
  });

  test("invalid_field marks the Field it names", async () => {
    await submitWith(responseInvalidField);
    const name = screen.getByLabelText("Full name");
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByLabelText("Password").hasAttribute("aria-invalid")).toBe(
      false
    );
  });

  test("an invalid_field naming email marks the Email Field", async () => {
    await submitWith({
      status: 422,
      body: { error: "invalid_field", field: "email" },
    });
    const email = screen.getByLabelText("Email");
    expect(email.getAttribute("aria-invalid")).toBe("true");
    expect(
      document.getElementById(email.getAttribute("aria-describedby") ?? "")
        ?.textContent
    ).toBe("Enter a valid email address.");
  });

  test("a 201-character password the platform refuses marks the Password Field", async () => {
    const fetchMock = answerWith(responseInvalidPassword);
    const onStateChange = vi.fn();
    const { container } = render(<Block onStateChange={onStateChange} />);
    fill("Full name", "Ada");
    fill("Email", "ada@example.org");
    fill("Password", `A-${"a".repeat(197)}0!`);
    fireEvent.submit(getForm(container));
    await waitFor(() =>
      expect(onStateChange).toHaveBeenLastCalledWith(
        "error",
        expect.any(String)
      )
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Password").getAttribute("aria-invalid")).toBe(
      "true"
    );
  });
});

describe("after submit", () => {
  test("confirm-email with action page navigates to the page", async () => {
    answerWith(responseCheckEmail);
    const onStateChange = vi.fn();
    const { container } = render(
      <Block
        action="page"
        actionPage="/welcome"
        onStateChange={onStateChange}
      />
    );
    fillAll();
    fireEvent.submit(getForm(container));
    await waitFor(() => expect(navigateTo).toHaveBeenCalledWith("/welcome"));
  });

  test.each([
    ["invite-only", responseInviteOnly],
    ["error", responseNotFound],
  ] as const)("%s never navigates", async (state, fixture) => {
    answerWith(fixture);
    const onStateChange = vi.fn();
    const { container } = render(
      <Block
        action="page"
        actionPage="/welcome"
        onStateChange={onStateChange}
      />
    );
    fillAll();
    fireEvent.submit(getForm(container));
    await waitFor(() =>
      expect(onStateChange).toHaveBeenLastCalledWith(state, expect.any(String))
    );
    expect(navigateTo).not.toHaveBeenCalled();
  });
});

describe("the Password Field", () => {
  test("its input is a required new-password input with the package's limits", () => {
    render(<Block />);
    const input = screen.getByLabelText("Password");
    expect(input.getAttribute("type")).toBe("password");
    expect(input.getAttribute("name")).toBe("password");
    expect(input.getAttribute("autocomplete")).toBe("new-password");
    expect(input.getAttribute("minlength")).toBe("8");
    expect(input.getAttribute("maxlength")).toBe("200");
    expect(input.hasAttribute("required")).toBe(true);
  });

  test("a designer maxLength of 500 leaves 200, one of 100 gives 100", () => {
    for (const [maxLength, expected] of [
      [500, "200"],
      [100, "100"],
    ] as const) {
      render(
        <Sdk renderer={undefined}>
          <JoinForm record={membershipId} data={forms}>
            <TestPassword inputProps={{ maxLength }} />
          </JoinForm>
        </Sdk>
      );
      expect(screen.getByLabelText("Password").getAttribute("maxlength")).toBe(
        expected
      );
      cleanup();
    }
  });

  test("the Email input stops at 320 characters", () => {
    render(<Block />);
    expect(screen.getByLabelText("Email").getAttribute("maxlength")).toBe(
      "320"
    );
  });

  test.each([
    ["canvas", "data undefined", undefined],
    ["canvas", "an unknown form", forms],
    ["preview", "data undefined", undefined],
    ["preview", "an unknown form", forms],
    [undefined, "data undefined", undefined],
    [undefined, "an unknown form", forms],
  ] as const)(
    "%s, %s: a password input with no value, whatever its props",
    (renderer, _case, data) => {
      render(
        <Sdk renderer={renderer}>
          <JoinForm
            record={data === undefined ? membershipId : missingFormId}
            data={data}
          >
            <TestPassword
              inputProps={{ value: "designer-value", defaultValue: "other" }}
            />
          </JoinForm>
        </Sdk>
      );
      const input = screen.getByLabelText("Password") as HTMLInputElement;
      expect(input.getAttribute("type")).toBe("password");
      expect(input.getAttribute("autocomplete")).toBe("new-password");
      expect(input.hasAttribute("value")).toBe(false);
      expect(input.value).toBe("");
    }
  );

  test("outside any root it still renders a password input", () => {
    render(
      <Sdk renderer={undefined}>
        <TestPassword />
      </Sdk>
    );
    expect(screen.getByLabelText("Password").getAttribute("type")).toBe(
      "password"
    );
  });

  test("a field prop passed to it changes nothing", () => {
    render(
      <Sdk renderer={undefined}>
        <JoinForm record={membershipId} data={forms}>
          <PasswordField
            data-testid="password-field"
            {...({ field: "email" } as Record<string, unknown>)}
          >
            <FieldLabel>Password</FieldLabel>
            <FieldInput />
          </PasswordField>
        </JoinForm>
      </Sdk>
    );
    const input = screen.getByLabelText("Password");
    expect(input.getAttribute("name")).toBe("password");
    expect(input.getAttribute("type")).toBe("password");
    expect(
      screen.getByTestId("password-field").getAttributeNames()
    ).not.toContain("field");
  });
});

describe("the Terms line", () => {
  test("renders the sentence with the two fixed links", () => {
    render(<Block />);
    const terms = screen.getByRole("link", { name: "Terms of Service" });
    const privacy = screen.getByRole("link", { name: "Privacy Policy" });
    expect(terms.getAttribute("href")).toBe("https://app.organizeos.org/terms");
    expect(privacy.getAttribute("href")).toBe(
      "https://app.organizeos.org/privacy"
    );
    for (const link of [terms, privacy]) {
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    }
    expect(terms.closest("p")?.textContent).toBe(
      "By joining, you agree to the Terms of Service and have read the Privacy Policy."
    );
  });

  test("children, href and appOrigin passed to it change nothing", () => {
    render(
      <Sdk renderer={undefined}>
        <TermsLine
          data-testid="terms"
          {...({
            href: "https://evil.example/terms",
            appOrigin: "https://evil.example",
          } as Record<string, unknown>)}
        >
          Something else
        </TermsLine>
      </Sdk>
    );
    const line = screen.getByTestId("terms");
    expect(line.textContent).toBe(
      "By joining, you agree to the Terms of Service and have read the Privacy Policy."
    );
    expect(line.getAttributeNames()).not.toContain("href");
    expect(line.getAttributeNames()).not.toContain("apporigin");
    expect(
      Array.from(line.querySelectorAll("a")).map((link) =>
        link.getAttribute("href")
      )
    ).toEqual([
      "https://app.organizeos.org/terms",
      "https://app.organizeos.org/privacy",
    ]);
  });
});

describe("unavailable on a published page", () => {
  test.each([
    ["no Terms line", { terms: false }],
    ["no Password Field", { password: false }],
    ["no Email Field", { email: false }],
    ["no Full name Field", { name: false }],
    ["a hidden Terms line", { hideTerms: true }],
  ] as const)(
    "%s: shows Unavailable and never posts",
    async (_case, options) => {
      const fetchMock = answerWith(responseCheckEmail);
      const onStateChange = vi.fn();
      const { container } = render(
        <Block {...options} onStateChange={onStateChange} />
      );
      for (const label of ["Full name", "Email", "Password"]) {
        if (screen.queryByLabelText(label) !== null) {
          fill(
            label,
            label === "Password" ? "A-good-passw0rd" : "x@example.org"
          );
        }
      }
      fireEvent.submit(getForm(container));
      await waitFor(() =>
        expect(onStateChange).toHaveBeenLastCalledWith(
          "unavailable",
          expect.any(String)
        )
      );
      expect(fetchMock).not.toHaveBeenCalled();
    }
  );

  test("a Terms line with rects posts", async () => {
    const fetchMock = answerWith(responseCheckEmail);
    const { container } = render(<Block />);
    fillAll();
    fireEvent.submit(getForm(container));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  });

  test.each([
    ["no record", { record: undefined }],
    ["a contact form", { record: contactFormId }],
    ["a newsletter form", { record: newsletterId }],
    ["an unknown id", { record: missingFormId }],
    ["missing data", { data: undefined }],
  ] as const)("%s: Unavailable on mount, and never posts", async (_c, opts) => {
    const fetchMock = answerWith(responseCheckEmail);
    const onStateChange = vi.fn();
    const { container } = render(
      <Block {...opts} onStateChange={onStateChange} />
    );
    await waitFor(() =>
      expect(onStateChange).toHaveBeenCalledWith(
        "unavailable",
        "This form is not available right now."
      )
    );
    fireEvent.submit(getForm(container));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("the builder never posts", () => {
  test.each(["canvas", "preview"] as const)("%s", async (renderer) => {
    const fetchMock = answerWith(responseCheckEmail);
    const onStateChange = vi.fn();
    const { container } = render(
      <Block renderer={renderer} onStateChange={onStateChange} />
    );
    fillAll();
    fireEvent.submit(getForm(container));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(onStateChange).not.toHaveBeenCalled();
  });
});

describe("several on one page", () => {
  test("two Join Forms keep their own ids, posts and errors", async () => {
    const fetchMock = answerWith(responseInvalidPassword);
    const first = vi.fn();
    const second = vi.fn();
    const { container } = render(
      <>
        <Block onStateChange={first} />
        <Block onStateChange={second} />
      </>
    );
    const passwords = screen.getAllByLabelText("Password");
    expect(passwords).toHaveLength(2);
    expect(passwords[0].id).not.toBe(passwords[1].id);
    const labels = container.querySelectorAll("label");
    const fors = Array.from(labels).map((label) => label.htmlFor);
    expect(new Set(fors).size).toBe(fors.length);

    const [nameA] = screen.getAllByLabelText("Full name");
    const [emailA] = screen.getAllByLabelText("Email");
    fireEvent.change(nameA, { target: { value: "Ada Lovelace" } });
    fireEvent.change(emailA, { target: { value: "ada@example.org" } });
    fireEvent.change(passwords[0], { target: { value: "short" } });
    fireEvent.submit(container.querySelectorAll("form")[0]);
    await waitFor(() =>
      expect(first).toHaveBeenLastCalledWith("error", expect.any(String))
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({
      email: "ada@example.org",
      password: "short",
    });
    expect(second).not.toHaveBeenCalled();
    expect(passwords[0].getAttribute("aria-invalid")).toBe("true");
    expect(passwords[1].hasAttribute("aria-invalid")).toBe(false);
  });
});

describe("canvas check", () => {
  const textOf = (container: HTMLElement) =>
    getCanvasCheck(container)?.textContent ?? "";

  test("a complete block draws nothing", () => {
    const { container } = render(<Block renderer="canvas" />);
    expect(getCanvasCheck(container)).toBeNull();
  });

  test.each([
    [{ email: false }, "Add a Field for email"],
    [{ password: false }, "Add a Password Field"],
    [{ terms: false }, "Add the Terms line"],
    [{ submit: false }, "Add a Submit Button."],
    [{ name: false }, 'Add a Field for "Full name" (name)'],
    [{ record: undefined }, "No form is picked."],
    [{ record: contactFormId }, "not a membership form"],
    [{ record: missingFormId }, "Its form is not available"],
    [{ data: undefined }, "Its Forms data is missing"],
  ] as const)("%o: %s", (options, text) => {
    const { container } = render(<Block renderer="canvas" {...options} />);
    expect(textOf(container)).toContain(text);
  });

  test("a Field the form lacks, or with no form field", () => {
    const { container } = render(
      <Block
        renderer="canvas"
        extra={
          <>
            <TestField name="favorite_color" label="Favorite color" />
            <TestField name="" label="Nothing" />
          </>
        }
      />
    );
    expect(textOf(container)).toContain(
      'A Field is set to "favorite_color", which its form does not have.'
    );
    expect(textOf(container)).toContain("A Field has no form field.");
  });

  test("a plain Field keyed password never stands in for the Password Field", () => {
    const { container } = render(
      <Block
        renderer="canvas"
        password={false}
        extra={<TestField name="password" label="Password" />}
      />
    );
    expect(textOf(container)).toContain("Add a Password Field");
    expect(textOf(container)).toContain(
      'A Field is set to "password", which a Join Form never sends.'
    );
  });

  test("states that hide the form's content do not report its parts", () => {
    const { container } = render(
      <Block
        renderer="canvas"
        state="invite-only"
        email={false}
        password={false}
        terms={false}
        submit={false}
      />
    );
    expect(getCanvasCheck(container)).toBeNull();
  });

  test("never on a published page or in the preview", () => {
    for (const renderer of [undefined, "preview"] as const) {
      const { container } = render(
        <Block renderer={renderer} terms={false} submit={false} />
      );
      expect(getCanvasCheck(container)).toBeNull();
      cleanup();
    }
  });

  test("a Join Form inside another root, or inside a native form", () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const { container } = render(
      <form>
        <Block renderer="canvas" />
      </form>
    );
    expect(textOf(container)).toContain("It sits inside a Form.");
    cleanup();
    const nested = render(
      <Sdk renderer="canvas">
        <JoinForm record={membershipId} data={forms}>
          <Block renderer="canvas" />
        </JoinForm>
      </Sdk>
    );
    const checks = nested.container.querySelectorAll(
      "[data-organizeos-canvas-check]"
    );
    // the outer root lacks its parts; the inner one sits inside it
    expect(checks).toHaveLength(2);
    expect(checks[1].textContent).toContain(
      "It sits inside another OrganizeOS form."
    );
    consoleError.mockRestore();
  });
});

// Builder forms spec 9 on a Join Form: a site form's Field with props
// renders from them on the canvas and in the preview; on a published page the
// definition wins and a Field it lacks renders nothing.
describe("a membership site form", () => {
  const siteId = "9d1e2f3a-4b5c-4d6e-8f70-1a2b3c4d5e6f";
  const siteData = {
    data: [
      ...forms.data,
      {
        id: siteId,
        kind: "membership",
        site: true,
        name: "Home: Member signup",
        fields: [
          { name: "name", label: "Full name", type: "text", required: true },
          { name: "email", label: "Email", type: "email", required: true },
          {
            name: "cf_3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b",
            label: "Age",
            type: "number",
            required: false,
          },
        ],
      },
    ],
  };

  const SiteBlock = ({
    renderer,
    onStateChange,
    withPhone = true,
    withName = true,
  }: {
    renderer: Renderer;
    onStateChange?: (state: JoinFormState, message: string) => void;
    withPhone?: boolean;
    withName?: boolean;
  }) => (
    <Sdk renderer={renderer}>
      <JoinForm
        record={siteId}
        data={siteData}
        onStateChange={onStateChange}
        {...({ siteForm: "membership" } as Record<string, unknown>)}
      >
        {withName && (
          <TestField name="name" label="Full name" fieldType="text" required />
        )}
        <TestField name="email" label="Email" fieldType="email" required />
        {withPhone && (
          <TestField name="phone" label="Phone" fieldType="phone" required />
        )}
        <TestPassword />
        <SubmitButton>Join</SubmitButton>
        <TermsLine />
      </JoinForm>
    </Sdk>
  );

  const phoneOf = (container: HTMLElement) =>
    container.querySelector<HTMLInputElement>('[name="phone"]');

  test.each([
    ["canvas", true, true],
    ["preview", true, true],
    [undefined, false, false],
  ] as const)(
    "%s: a Field with props the definition lacks renders %s, required %s",
    (renderer, renders, required) => {
      const { container } = render(<SiteBlock renderer={renderer} />);
      const input = phoneOf(container);
      expect(input !== null).toBe(renders);
      if (input !== null) {
        expect(input.required).toBe(required);
        expect(input.type).toBe("tel");
      }
    }
  );

  test("a published page whose definition lacks a Field's key does not send it", async () => {
    const fetchMock = answerWith(responseCheckEmail);
    const { container } = render(<SiteBlock renderer={undefined} />);
    fillAll();
    fireEvent.submit(getForm(container));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const { body } = sentBody(fetchMock);
    expect(body.form_id).toBe(siteId);
    // phone is on the page but not in the live definition
    expect(body.fields).toEqual({ name: "Ada Lovelace" });
  });

  test("the siteForm mark never reaches the DOM", () => {
    for (const renderer of ["canvas", undefined] as const) {
      const { container } = render(<SiteBlock renderer={renderer} />);
      expect(getForm(container).getAttributeNames()).not.toContain("siteform");
      cleanup();
    }
  });

  test("the canvas check names no missing or extra form field, but still a missing Password or Terms", () => {
    const complete = render(<SiteBlock renderer="canvas" withName={false} />);
    // name is the panel's to name, and phone is a Field not yet published
    expect(getCanvasCheck(complete.container)).toBeNull();
    cleanup();
    const { container } = render(
      <Sdk renderer="canvas">
        <JoinForm record={siteId} data={siteData}>
          <TestField name="email" label="Email" fieldType="email" required />
          <SubmitButton>Join</SubmitButton>
        </JoinForm>
      </Sdk>
    );
    const text = getCanvasCheck(container)?.textContent ?? "";
    expect(text).not.toContain('Add a Field for "Full name"');
    expect(text).toContain("Add a Password Field");
    expect(text).toContain("Add the Terms line");
  });

  test("a published page missing the Full name Field shows Unavailable", async () => {
    const fetchMock = answerWith(responseCheckEmail);
    const onStateChange = vi.fn();
    const { container } = render(
      <SiteBlock
        renderer={undefined}
        withName={false}
        onStateChange={onStateChange}
      />
    );
    fill("Email", "ada@example.org");
    fill("Password", "A-good-passw0rd");
    fireEvent.submit(getForm(container));
    await waitFor(() =>
      expect(onStateChange).toHaveBeenLastCalledWith(
        "unavailable",
        expect.any(String)
      )
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
