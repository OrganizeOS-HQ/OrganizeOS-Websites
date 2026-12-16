import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { page, userEvent } from "@vitest/browser/context";
import { enableMapSet } from "immer";
import { TooltipProvider } from "@webstudio-is/design-system";
import type { Project } from "@webstudio-is/project";
import { createDefaultPages } from "@webstudio-is/project-build";
import { renderData } from "@webstudio-is/template";
import { showAttribute } from "@webstudio-is/react-sdk";
import * as defaultMetas from "@webstudio-is/sdk-components-react/metas";
import {
  type Instance,
  type Prop,
  coreMetas,
  encodeDataSourceVariable,
} from "@webstudio-is/sdk";
import * as organizeosMetas from "@organizeos/site-components/metas";
import * as organizeosTemplates from "@organizeos/site-components/templates";
import { $ } from "@organizeos/site-components/site-templates";
// The body of GET /v1/forms, the platform's contract fixture.
import formsBody from "../../../../../../../packages/sdk-components-organizeos/src/__fixtures__/forms.json";
import {
  $organizeosSite,
  $propValuesByInstanceSelector,
  $registeredComponentMetas,
  getInstanceKey,
  registerComponentLibrary,
  selectInstance,
} from "~/shared/nano-states";
import { $dataSourceVariables } from "~/shared/nano-states/variables";
import { $selectedPageId } from "~/shared/nano-states/pages";
import { $authPermit, $builderMode } from "~/shared/nano-states/misc";
import { registerContainers, serverSyncStore } from "~/shared/sync/sync-stores";
import {
  $assets,
  $breakpoints,
  $dataSources,
  $instances,
  $pages,
  $project,
  $props,
  $resources,
  $styleSourceSelections,
  $styleSources,
  $styles,
} from "~/shared/sync/data-stores";
import { PropsSectionContainer } from "../props-section/props-section";

// the forms door client: the site form rows read the catalog (Task 10)
const { getFormsCatalog, getFormsAccess, listDoorForms, saveFormSettings } =
  vi.hoisted(() => ({
    getFormsCatalog: vi.fn(),
    getFormsAccess: vi.fn(),
    listDoorForms: vi.fn(),
    saveFormSettings: vi.fn(),
  }));
vi.mock("~/builder/features/organizeos-panel/forms-api", () => ({
  getFormsCatalog,
  getFormsAccess,
  createSiteForm: vi.fn(),
  listDoorForms,
  saveFormSettings,
}));
import { resetDoorForms } from "~/builder/features/organizeos-panel/form-settings";
import { addSignupField } from "~/builder/features/organizeos-panel/signup-fields";
import { renderControl } from "./combined";
import {
  getOrganizeosControl,
  getStateVariableId,
  isOrganizeosHiddenProp,
} from "./organizeos-controls";

vi.mock("~/shared/builder-api", () => ({
  builderApi: { toast: { error: vi.fn(), info: vi.fn() } },
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

enableMapSet();
registerContainers();
$registeredComponentMetas.set(
  new Map(Object.entries({ ...defaultMetas, ...coreMetas }))
);
registerComponentLibrary({
  namespace: "@organizeos/site-components",
  components: {},
  metas: organizeosMetas,
  templates: organizeosTemplates,
});

const ns = "@organizeos/site-components";
const signupForm = `${ns}:SignupForm`;
const joinForm = `${ns}:JoinForm`;
const [newsletter, contactForm, membershipForm] = formsBody.data;

// Radix's ScrollArea and the select observe their size
class FakeResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

let root: Root | undefined;
let container: HTMLElement | undefined;

// Lets the prop values, computed asynchronously, settle.
const settle = () =>
  act(async () => {
    for (let turn = 0; turn < 5; turn += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  });

/**
 * A Signup Form whose `data` is bound to a variable holding the Forms body and
 * whose form is Newsletter.
 */
const setProject = (
  template = organizeosTemplates.SignupForm.template,
  record: string = newsletter.id
) => {
  const data = renderData(<$.Body ws:id="bodyId">{template}</$.Body>);
  const formRoot = [...data.instances.values()].find(
    (instance) =>
      instance.component === signupForm || instance.component === joinForm
  ) as Instance;
  const props = new Map(data.props);
  for (const prop of [
    {
      id: "data-prop",
      instanceId: formRoot.id,
      name: "data",
      type: "expression",
      value: encodeDataSourceVariable("forms-variable"),
    },
    {
      id: "record-prop",
      instanceId: formRoot.id,
      name: "record",
      type: "string",
      value: record,
    },
  ] satisfies Prop[]) {
    props.set(prop.id, prop);
  }
  $instances.set(data.instances);
  $props.set(props);
  $breakpoints.set(data.breakpoints);
  $styles.set(data.styles);
  $styleSources.set(data.styleSources);
  $styleSourceSelections.set(data.styleSourceSelections);
  $assets.set(new Map());
  $resources.set(new Map());
  $dataSources.set(
    new Map(data.dataSources).set("forms-variable", {
      type: "variable",
      id: "forms-variable",
      scopeInstanceId: formRoot.id,
      name: "Forms",
      value: { type: "json", value: formsBody },
    })
  );
  $dataSourceVariables.set(new Map());
  const pages = createDefaultPages({ rootInstanceId: "bodyId" });
  $pages.set(pages);
  $selectedPageId.set(pages.homePageId);
  $builderMode.set("design");
  $authPermit.set("build");
  $project.set({ id: "project-1" } as Project);
  serverSyncStore.transactionManager.currentStack = [];
  serverSyncStore.transactionManager.undoneStack = [];
  $organizeosSite.set({
    organizationId: "org-1",
    manageUrl: "https://app.example.org/dashboard",
    platformUrl: "https://app.example.org",
    blocksEnabled: true,
  });
  selectInstance([formRoot.id, "bodyId"]);
  return formRoot.id;
};

const renderPanel = async (rootId: string, width = 240) => {
  container = document.createElement("div");
  container.style.width = `${width}px`;
  document.body.appendChild(container);
  root = createRoot(container);
  const instance = $instances.get().get(rootId) as Instance;
  await act(async () =>
    root?.render(
      createElement(
        TooltipProvider,
        null,
        createElement(PropsSectionContainer, {
          selectedInstance: instance,
          selectedInstanceKey: getInstanceKey([rootId, "bodyId"]),
        })
      )
    )
  );
  await settle();
  return container;
};

const fieldInstances = () =>
  [...$instances.get().values()].filter(
    (instance) => instance.component === `${ns}:Field`
  );

const fieldNames = () =>
  [...$props.get().values()]
    .filter(
      (prop) =>
        prop.name === "field" &&
        $instances.get().get(prop.instanceId)?.component === `${ns}:Field`
    )
    .map((prop) => (prop.type === "string" ? prop.value : prop.type));

const checkbox = (host: HTMLElement, label: string) => {
  const element = Array.from(host.querySelectorAll("label")).find(
    (item) => item.textContent === label
  );
  const id = element?.getAttribute("for");
  return host.querySelector<HTMLButtonElement>(`[id="${id}"]`);
};

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  // the form's own settings rows (Task 11) read F0, F1 and F2
  resetDoorForms();
  listDoorForms.mockReset();
  saveFormSettings.mockReset();
  listDoorForms.mockResolvedValue({ ok: false, error: "unavailable" });
  getFormsCatalog.mockResolvedValue({
    ok: true,
    value: { fields: [], lists: [] },
  });
  getFormsAccess.mockResolvedValue({
    ok: true,
    value: { orgName: "Org", canEditPrivate: true, smsAvailable: false },
  });
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = undefined;
  container = undefined;
  vi.unstubAllGlobals();
});

describe("getOrganizeosControl", () => {
  const kind = (component: undefined | string, propName: string) =>
    getOrganizeosControl({ component, propName, instanceSelector: undefined });

  test("the Signup Form's rows, and actionPage hidden", () => {
    expect(kind(signupForm, "record")).toBe("signup-record");
    expect(kind(signupForm, "state")).toBe("signup-state");
    expect(kind(signupForm, "data")).toBe("signup-fields");
    expect(kind(signupForm, "action")).toBe("signup-after-submit");
    expect(kind(signupForm, "actionPage")).toBe("hidden");
    expect(kind(signupForm, "id")).toBeUndefined();
  });

  // fork PR 3, Task 6
  test("the Join Form's rows are the Signup Form's, actionPage and siteForm hidden", () => {
    expect(kind(joinForm, "record")).toBe("signup-record");
    expect(kind(joinForm, "state")).toBe("signup-state");
    expect(kind(joinForm, "data")).toBe("signup-fields");
    expect(kind(joinForm, "action")).toBe("signup-after-submit");
    expect(kind(joinForm, "actionPage")).toBe("hidden");
    expect(kind(joinForm, "siteForm")).toBe("hidden");
    expect(kind(`${ns}:PasswordField`, "id")).toBeUndefined();
  });

  test("a root's siteForm and a Field's fieldType, options and required have no row", () => {
    expect(kind(signupForm, "siteForm")).toBe("hidden");
    for (const propName of ["fieldType", "options", "required"]) {
      expect(kind(`${ns}:Field`, propName), propName).toBe("hidden");
    }
    // the Field's own row is untouched outside a form
    expect(kind(`${ns}:Field`, "field")).toBeUndefined();
  });

  test("isOrganizeosHiddenProp names the props no row draws, for the + menu to leave out", () => {
    expect(isOrganizeosHiddenProp(signupForm, "siteForm")).toBe(true);
    for (const propName of ["fieldType", "options", "required"]) {
      expect(isOrganizeosHiddenProp(`${ns}:Field`, propName), propName).toBe(
        true
      );
    }
    expect(isOrganizeosHiddenProp(signupForm, "record")).toBe(false);
    expect(isOrganizeosHiddenProp(`${ns}:Field`, "field")).toBe(false);
    expect(isOrganizeosHiddenProp("Box", "required")).toBe(false);
    expect(isOrganizeosHiddenProp(undefined, "siteForm")).toBe(false);
  });

  test("the RSVP Form keeps its record picker and upstream's other controls", () => {
    expect(kind(`${ns}:RsvpForm`, "record")).toBe("record");
    for (const propName of ["data", "state", "action", "actionPage"]) {
      expect(kind(`${ns}:RsvpForm`, propName)).toBeUndefined();
    }
  });

  test("the Shop blocks' rows: Show and Product, and Columns stays upstream's", () => {
    expect(kind(`${ns}:ProductGrid`, "show")).toBe("product-show");
    expect(kind(`${ns}:ProductGrid`, "columns")).toBeUndefined();
    expect(kind(`${ns}:ProductCard`, "product")).toBe("product-card");
    for (const propName of ["id", "class", "show"]) {
      expect(kind(`${ns}:ProductCard`, propName)).toBeUndefined();
    }
    expect(kind(`${ns}:ProductGrid`, "product")).toBeUndefined();
    expect(kind(`${ns}:Price`, "cents")).toBeUndefined();
  });

  // builder donations spec 7.4; plan F1, F-D15
  test("the Giving blocks' rows, and the props written at insert hidden", () => {
    expect(kind(`${ns}:DonationForm`, "target")).toBe("giving-target");
    expect(kind(`${ns}:DonationForm`, "state")).toBe("giving-state");
    expect(kind(`${ns}:DonationForm`, "afterGift")).toBe("giving-after-gift");
    for (const prop of ["organizationId", "platformOrigin", "afterGiftPage"]) {
      expect(kind(`${ns}:DonationForm`, prop), prop).toBe("hidden");
    }
    expect(kind(`${ns}:GoalProgress`, "record")).toBe("giving-record");
    expect(kind(`${ns}:GoalProgress`, "data")).toBe("hidden");
    expect(kind(`${ns}:GoalProgress`, "showDonors")).toBeUndefined();
  });

  test("anything else is upstream's", () => {
    expect(kind("Box", "record")).toBeUndefined();
    expect(kind(undefined, "data")).toBeUndefined();
    expect(kind("SignupForm", "data")).toBeUndefined();
  });

  test("renderControl draws nothing for actionPage", () => {
    const rootId = setProject();
    expect(
      renderControl({
        instanceId: rootId,
        meta: { type: "string", control: "url", required: false },
        prop: undefined,
        propName: "actionPage",
        computedValue: undefined,
        onChange: () => {},
      })
    ).toBeUndefined();
  });
});

describe("getStateVariableId", () => {
  test("a single variable reference, and nothing else", () => {
    expect(getStateVariableId("$ws$dataSource$abc")).toBe("abc");
    expect(getStateVariableId(" $ws$dataSource$abc ")).toBe("abc");
    expect(getStateVariableId(`$ws$dataSource$abc ?? "initial"`)).toBe(
      undefined
    );
    expect(getStateVariableId(`"error"`)).toBeUndefined();
  });
});

describe("the Signup Form's Settings", () => {
  test("reads Form, State, Fields and After submit in that order, with no Forms data row and no Page row while After submit is Message", async () => {
    const host = await renderPanel(setProject());
    const text = host.textContent ?? "";
    const positions = ["Form", "State", "Fields", "After submit"].map((label) =>
      Array.from(host.querySelectorAll("*")).findIndex(
        (element) =>
          element.children.length === 0 && element.textContent === label
      )
    );
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(text).not.toContain("Forms data");
    expect(text).not.toContain("Choose page");
    expect(host.querySelector("[data-after-submit-page]")).toBeNull();
    // the form's name alone, its kind for the highlighted option
    expect(text).toContain("Newsletter");
    expect(text).not.toContain("(Newsletter)");
  });

  test("choosing another Form writes it and adds its missing required Fields, in one undo step", async () => {
    const rootId = setProject();
    const host = await renderPanel(rootId);
    const combobox = host.querySelector<HTMLElement>('[role="combobox"]');
    await userEvent.click(combobox as HTMLElement);
    await userEvent.click(
      page.getByRole("option", { name: "Get in touch", exact: true })
    );
    await settle();
    const record = [...$props.get().values()].find(
      (prop) => prop.instanceId === rootId && prop.name === "record"
    );
    expect(record).toMatchObject({ type: "string", value: contactForm.id });
    // email kept, first_name left, name and message added
    expect(fieldNames()).toEqual(["email", "first_name", "name", "message"]);
    expect(serverSyncStore.transactionManager.currentStack).toHaveLength(1);
    expect(host.querySelector("[data-signup-warning]")?.textContent).toBe(
      "Not in form: first_name"
    );
  });

  // builder forms spec 9 (plan 2026-11-13-builder-forms-fork-p2, Task 9)
  const withSiteForms = (record?: string) => {
    const rootId = setProject();
    if (record !== undefined) {
      const props = new Map($props.get());
      props.set("record-prop", {
        id: "record-prop",
        instanceId: rootId,
        name: "record",
        type: "string",
        value: record,
      });
      $props.set(props);
    }
    $organizeosSite.set({
      ...$organizeosSite.get()!,
      subdomain: "riverside",
      siteFormsEnabled: true,
    });
    return rootId;
  };
  const stateLabels = (host: HTMLElement) =>
    Array.from(
      host.querySelectorAll(
        '[role="radio"][aria-label], [role="group"] button'
      ),
      (button) => button.getAttribute("aria-label")
    ).filter((label) => label !== null);

  test("with the site forms switch on, a contact form's State has no Check email", async () => {
    const contact = formsBody.data.find(
      (form) => form.kind === "contact-form"
    )!;
    const host = await renderPanel(withSiteForms(contact.id));
    expect(stateLabels(host)).toEqual([
      "Initial",
      "Submitting",
      "Success",
      "Error",
      "Unavailable",
    ]);
  });

  test("with the site forms switch on, the Form row links its form's CRM editor in a new tab", async () => {
    const host = await renderPanel(withSiteForms());
    const link = host.querySelector<HTMLAnchorElement>(
      'a[aria-label="Open in CRM"]'
    );
    expect(link?.href).toBe(
      `https://app.example.org/riverside/pages/signup/${newsletter.id}`
    );
    expect(link?.target).toBe("_blank");
    expect(link?.rel).toBe("noopener noreferrer");
  });

  test("with the switch off, the Form row has no CRM link and State keeps six buttons", async () => {
    const host = await renderPanel(setProject());
    expect(host.querySelector('a[aria-label="Open in CRM"]')).toBeNull();
    expect(stateLabels(host)).toHaveLength(6);
  });

  test("a site form's Fields: one row per key, a lock on Email, a required toggle and a remove", async () => {
    getFormsCatalog.mockResolvedValue({
      ok: true,
      value: {
        fields: [
          {
            key: "email",
            label: "Email",
            type: "email",
            locked: true,
            custom: false,
          },
          {
            key: "first_name",
            label: "First name",
            type: "text",
            locked: false,
            custom: false,
          },
          {
            key: "phone",
            label: "Phone",
            type: "phone",
            locked: false,
            custom: false,
          },
        ],
        lists: [],
      },
    });
    getFormsAccess.mockResolvedValue({
      ok: true,
      value: { orgName: "Org", canEditPrivate: true, smsAvailable: false },
    });
    const rootId = withSiteForms();
    const props = new Map($props.get());
    props.set("mark", {
      id: "mark",
      instanceId: rootId,
      name: "siteForm",
      type: "string",
      value: "contact-signup",
    });
    $props.set(props);
    const host = await renderPanel(rootId);
    const rows = Array.from(host.querySelectorAll("[data-site-field]"));
    expect(rows.map((row) => row.getAttribute("data-site-field"))).toEqual([
      "email",
      "first_name",
    ]);
    const [email, first] = rows;
    expect(email.querySelector('[aria-label="Locked"]')).not.toBeNull();
    expect(email.querySelector('[aria-label="Remove"]')).toBeNull();
    const toggle = first.querySelector<HTMLButtonElement>(
      'button[aria-label="Required"]'
    );
    expect(toggle?.getAttribute("aria-pressed")).toBe("false");
    await act(async () => toggle?.click());
    await settle();
    expect(
      [...$props.get().values()].some(
        (prop) => prop.name === "required" && prop.value === true
      )
    ).toBe(true);
    const remove = first.querySelector<HTMLButtonElement>(
      'button[aria-label="Remove"]'
    );
    await act(async () => remove?.click());
    await settle();
    expect(fieldNames()).toEqual(["email"]);
    expect(host.querySelector('button[aria-label="Add field"]')).not.toBeNull();
  });

  const doorForm = (id: string) => ({
    id,
    title: "Form",
    site: false,
    published: true,
    fields: [],
    opt_in: "single" as const,
    lists: [] as string[],
    notify: ["staff@example.org"],
  });
  const settingsLabels = (host: HTMLElement) =>
    Array.from(
      host.querySelectorAll("label"),
      (label) => label.textContent
    ).filter(
      (label) =>
        label === "Lists" || label === "Confirm by email" || label === "Notify"
    );

  test("with the switch on, Fields is followed by Lists and Confirm by email; a contact form's After submit by Notify", async () => {
    listDoorForms.mockImplementation(async (_project, kind) => ({
      ok: true,
      value:
        kind === "contact-form"
          ? [doorForm(contactForm.id)]
          : [doorForm(newsletter.id)],
    }));
    let host = await renderPanel(withSiteForms());
    expect(settingsLabels(host)).toEqual(["Lists", "Confirm by email"]);
    act(() => root?.unmount());
    container?.remove();
    host = await renderPanel(withSiteForms(contactForm.id));
    expect(settingsLabels(host)).toEqual(["Lists", "Notify"]);
    // Lists under Fields, Notify under After submit
    const controls = Array.from(
      host.querySelectorAll("[data-organizeos-control]")
    );
    const kindOf = (label: string) =>
      controls
        .find((control) =>
          Array.from(control.querySelectorAll("label")).some(
            (item) => item.textContent === label
          )
        )
        ?.getAttribute("data-organizeos-control");
    expect(kindOf("Lists")).toBe("signup-fields");
    expect(kindOf("Notify")).toBe("signup-after-submit");
  });

  test("with the switch off, no Lists, Confirm by email or Notify", async () => {
    listDoorForms.mockResolvedValue({
      ok: true,
      value: [doorForm(newsletter.id)],
    });
    const host = await renderPanel(setProject());
    expect(settingsLabels(host)).toEqual([]);
    expect(listDoorForms).not.toHaveBeenCalled();
  });

  test("a failed settings save reads Not saved in the warning line; the next success clears it", async () => {
    listDoorForms.mockResolvedValue({
      ok: true,
      value: [doorForm(newsletter.id)],
    });
    saveFormSettings.mockResolvedValueOnce({ ok: false, error: "unavailable" });
    const host = await renderPanel(withSiteForms());
    const toggle = checkbox(host, "Confirm by email");
    expect(toggle?.getAttribute("role")).toBe("switch");
    await act(async () => toggle?.click());
    await settle();
    expect(host.querySelector("[data-signup-warning]")?.textContent).toBe(
      "Not saved"
    );
    expect(toggle?.getAttribute("aria-checked")).toBe("false");
    saveFormSettings.mockResolvedValueOnce({ ok: true, value: null });
    await act(async () => toggle?.click());
    await settle();
    expect(host.querySelector("[data-signup-warning]")).toBeNull();
    expect(toggle?.getAttribute("aria-checked")).toBe("true");
  });

  // final review I3
  test("a marked root with data unbound says so in a line with Reconnect", async () => {
    const rootId = withSiteForms();
    const props = new Map($props.get());
    props.delete("data-prop");
    props.set("mark", {
      id: "mark",
      instanceId: rootId,
      name: "siteForm",
      type: "string",
      value: "contact-signup",
    });
    $props.set(props);
    const host = await renderPanel(rootId);
    expect(host.querySelectorAll("[data-site-field]").length).toBeGreaterThan(
      0
    );
    expect(host.querySelector("[data-signup-data-unbound]")?.textContent).toBe(
      "No forms data. Reconnect"
    );
  });

  test("an unmarked root keeps the shipped Fields list", async () => {
    const host = await renderPanel(withSiteForms());
    expect(host.querySelectorAll("[data-site-field]")).toHaveLength(0);
  });

  test("State shows six buttons, Submitting among them", async () => {
    const host = await renderPanel(setProject());
    const labels = Array.from(
      host.querySelectorAll(
        '[role="radio"][aria-label], [role="group"] button'
      ),
      (button) => button.getAttribute("aria-label")
    ).filter((label) => label !== null);
    expect(labels).toEqual([
      "Initial",
      "Submitting",
      "Success",
      "Check email",
      "Error",
      "Unavailable",
    ]);
  });

  test("clicking Error shows the error on the canvas: the root's state is error and Form Content shows, with no prop written and no undo step", async () => {
    const rootId = setProject();
    const host = await renderPanel(rootId);
    const props = $props.get();
    const depth = serverSyncStore.transactionManager.currentStack.length;

    await userEvent.click(
      host.querySelector('[aria-label="Error"]') as HTMLElement
    );
    await settle();

    const content = [...$instances.get().values()].find(
      (instance) => instance.label === "Form Content"
    ) as Instance;
    const values = $propValuesByInstanceSelector.get();
    expect(values.get(getInstanceKey([rootId, "bodyId"]))?.get("state")).toBe(
      "error"
    );
    expect(
      values
        .get(getInstanceKey([content.id, rootId, "bodyId"]))
        ?.get(showAttribute)
    ).toBe(true);
    expect($props.get()).toBe(props);
    expect(serverSyncStore.transactionManager.currentStack.length).toBe(depth);
    expect(
      host.querySelector('[aria-label="Error"]')?.getAttribute("aria-checked")
    ).toBe("true");
  });

  test("an unbound state is read-only: State drives the canvas only, and writes nothing", async () => {
    const rootId = setProject();
    const onChange = vi.fn();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () =>
      root?.render(
        createElement(
          TooltipProvider,
          null,
          renderControl({
            instanceId: rootId,
            meta: {
              type: "string",
              control: "select",
              required: false,
              options: [],
            },
            prop: undefined,
            propName: "state",
            computedValue: "initial",
            onChange,
          })
        )
      )
    );
    const success = container.querySelector<HTMLButtonElement>(
      '[aria-label="Success"]'
    );
    expect(success?.disabled).toBe(true);
    await userEvent.click(success as HTMLElement, { force: true });
    expect(onChange).not.toHaveBeenCalled();
  });

  test("the Fields rows follow the form, lock Email while it exists, and check and uncheck a Field", async () => {
    const rootId = setProject();
    const host = await renderPanel(rootId);
    const rows = Array.from(host.querySelectorAll("label"))
      .map((label) => label.textContent)
      .filter((label) =>
        newsletter.fields.some((field) => field.label === label)
      );
    expect(rows).toEqual(newsletter.fields.map((field) => field.label));

    const email = checkbox(host, "Email");
    expect(email?.disabled).toBe(true);
    expect(email?.getAttribute("data-state")).toBe("checked");
    const lastName = checkbox(host, "Last name");
    expect(lastName?.getAttribute("data-state")).toBe("unchecked");

    await userEvent.click(lastName as HTMLElement);
    await settle();
    expect(fieldNames()).toEqual(["email", "first_name", "last_name"]);
    expect(checkbox(host, "Last name")?.getAttribute("data-state")).toBe(
      "checked"
    );

    await userEvent.click(checkbox(host, "First name") as HTMLElement);
    await settle();
    expect(fieldNames()).toEqual(["email", "last_name"]);
    expect(fieldInstances()).toHaveLength(2);
  });

  test("the warning line names what is wrong, in a few words", async () => {
    const rootId = setProject();
    const host = await renderPanel(rootId);
    expect(host.querySelector("[data-signup-warning]")).toBeNull();
    // a Field the form lacks
    const prop = [...$props.get().values()].find(
      (item) =>
        item.name === "field" &&
        item.type === "string" &&
        item.value === "first_name"
    ) as Prop;
    await act(async () => {
      $props.set(
        new Map($props.get()).set(prop.id, {
          ...prop,
          value: "nickname",
        } as Prop)
      );
    });
    await settle();
    expect(host.querySelector("[data-signup-warning]")?.textContent).toBe(
      "Not in form: nickname"
    );
  });

  test("with data unbound, Fields says so in a line with Reconnect, and still runs the checks that need no data", async () => {
    const rootId = setProject();
    const props = new Map($props.get());
    props.delete("data-prop");
    props.set("record-prop", {
      id: "record-prop",
      instanceId: rootId,
      name: "record",
      type: "string",
      value: "",
    });
    $props.set(props);
    // no Submit Button
    const submit = [...$instances.get().values()].find(
      (instance) => instance.component === `${ns}:SubmitButton`
    ) as Instance;
    const instances = new Map($instances.get());
    for (const instance of instances.values()) {
      if (instance.children.some((child) => child.value === submit.id)) {
        instances.set(instance.id, {
          ...instance,
          children: instance.children.filter(
            (child) => child.value !== submit.id
          ),
        });
      }
    }
    instances.delete(submit.id);
    $instances.set(instances);
    const host = await renderPanel(rootId);
    expect(host.querySelector("[data-signup-data-unbound]")?.textContent).toBe(
      "No forms data. Reconnect"
    );
    expect(host.querySelector("[data-signup-warning]")?.textContent).toBe(
      "No Submit Button"
    );
    // the org defaults still list their rows
    expect(checkbox(host, "Email")?.getAttribute("data-state")).toBe("checked");
  });

  test("bound data shows no No forms data line", async () => {
    const host = await renderPanel(setProject());
    expect(host.querySelector("[data-signup-data-unbound]")).toBeNull();
  });

  test("After submit maps Message to state, and Page shows the page select", async () => {
    const rootId = setProject();
    const host = await renderPanel(rootId);
    const radios = Array.from(host.querySelectorAll("label"))
      .map((label) => label.textContent)
      .filter((label) => label === "Message" || label === "Page");
    expect(radios).toEqual(["Message", "Page"]);

    const page = Array.from(host.querySelectorAll("label")).find(
      (label) => label.textContent === "Page"
    ) as HTMLLabelElement;
    await userEvent.click(page);
    await settle();
    const action = [...$props.get().values()].find(
      (prop) => prop.instanceId === rootId && prop.name === "action"
    );
    expect(action).toMatchObject({ type: "string", value: "page" });
    expect(host.querySelector("[data-after-submit-page]")).not.toBeNull();
    expect(host.textContent).toContain("Choose page");

    const message = Array.from(host.querySelectorAll("label")).find(
      (label) => label.textContent === "Message"
    ) as HTMLLabelElement;
    await userEvent.click(message);
    await settle();
    expect(
      [...$props.get().values()].find(
        (prop) => prop.instanceId === rootId && prop.name === "action"
      )
    ).toMatchObject({ type: "string", value: "state" });
  });

  test("Page writes actionPage through the props logic's change path", async () => {
    const rootId = setProject();
    const onChangeByPropName = vi.fn();
    const onChange = vi.fn();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () =>
      root?.render(
        createElement(
          TooltipProvider,
          null,
          renderControl({
            instanceId: rootId,
            meta: {
              type: "string",
              control: "radio",
              required: false,
              options: ["state", "page"],
            },
            prop: undefined,
            propName: "action",
            computedValue: "page",
            onChange,
            onChangeByPropName,
          })
        )
      )
    );
    const select = container.querySelector<HTMLElement>(
      "[data-after-submit-page] [role='combobox']"
    );
    await userEvent.click(select as HTMLElement);
    await userEvent.click(page.getByRole("option", { name: "Home" }));
    const homePageId = $pages.get()?.homePageId;
    expect(onChangeByPropName).toHaveBeenCalledWith("actionPage", {
      type: "page",
      value: homePageId,
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  test("a bound After submit is read-only, its page select included", async () => {
    const rootId = setProject();
    const props = new Map($props.get());
    props.set("action-prop", {
      id: "action-prop",
      instanceId: rootId,
      name: "action",
      type: "expression",
      value: `"page"`,
    });
    $props.set(props);
    const host = await renderPanel(rootId);
    const pageSelects = host.querySelectorAll<HTMLButtonElement>(
      "[data-after-submit-page] [role='combobox']"
    );
    expect(pageSelects.length).toBeGreaterThan(0);
    for (const select of pageSelects) {
      expect(select.disabled).toBe(true);
    }
  });

  test("no row is wider than a 240px panel", async () => {
    const rootId = setProject();
    const host = await renderPanel(rootId, 240);
    // with Page, the widest state of the panel
    await userEvent.click(
      Array.from(host.querySelectorAll("label")).find(
        (label) => label.textContent === "Page"
      ) as HTMLLabelElement
    );
    await settle();
    const { right } = host.getBoundingClientRect();
    const controls = host.querySelectorAll("[data-organizeos-control]");
    expect(controls).toHaveLength(4);
    const overflowing = Array.from(controls)
      .flatMap((control) => Array.from(control.querySelectorAll("*")))
      .filter((element) => element.getBoundingClientRect().right > right + 0.5);
    expect(
      overflowing.map((element) => element.outerHTML.slice(0, 80))
    ).toEqual([]);
  });
});

// fork PR 3 (plan 2026-11-15-builder-forms-fork-p3, Task 6, P4, P5)
describe("the Join Form's Form and State rows", () => {
  const joinProject = (siteFormsEnabled = false) => {
    const rootId = setProject(
      organizeosTemplates.JoinForm.template,
      membershipForm.id
    );
    $organizeosSite.set({ ...$organizeosSite.get()!, siteFormsEnabled });
    return rootId;
  };
  const stateLabels = (host: HTMLElement) =>
    Array.from(
      host.querySelectorAll(
        '[role="radio"][aria-label], [role="group"] button'
      ),
      (button) => button.getAttribute("aria-label")
    ).filter((label) => label !== null);
  const joinStates = [
    "Initial",
    "Submitting",
    "Check email",
    "Invite only",
    "Error",
    "Unavailable",
  ];

  test("reads Form, State, Fields and After submit in that order", async () => {
    const host = await renderPanel(joinProject());
    const positions = ["Form", "State", "Fields", "After submit"].map((label) =>
      Array.from(host.querySelectorAll("*")).findIndex(
        (element) =>
          element.children.length === 0 && element.textContent === label
      )
    );
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(host.textContent).toContain("Join us");
    expect(host.textContent).not.toContain("Org defaults");
  });

  test.each([false, true])(
    "State shows the Join Form's six buttons, Invite only among them, with the switch %s",
    async (siteFormsEnabled) => {
      const host = await renderPanel(joinProject(siteFormsEnabled));
      expect(stateLabels(host)).toEqual(joinStates);
      const invite = host.querySelector('[aria-label="Invite only"]');
      expect(invite?.querySelector("svg")).not.toBeNull();
    }
  );

  test.each([false, true])(
    "a Signup Form's State keeps its six shipped states, with the switch %s",
    async (siteFormsEnabled) => {
      setProject();
      $organizeosSite.set({ ...$organizeosSite.get()!, siteFormsEnabled });
      const host = await renderPanel(
        [...$instances.get().values()].find(
          (instance) => instance.component === signupForm
        )!.id
      );
      expect(stateLabels(host)).toEqual([
        "Initial",
        "Submitting",
        "Success",
        "Check email",
        "Error",
        "Unavailable",
      ]);
    }
  );

  test("with the switch on, the Form row lists membership forms, then New form", async () => {
    const host = await renderPanel(joinProject(true));
    const combobox = host.querySelector<HTMLElement>('[role="combobox"]');
    await userEvent.click(combobox as HTMLElement);
    const options = Array.from(
      document.querySelectorAll('[role="option"]'),
      (option) => option.textContent
    );
    // forms.json's seventh form is a site membership form (two-step forms):
    // site forms first
    expect(options).toEqual(["Home: Join us", "Join us", "New form"]);
    await userEvent.keyboard("{Escape}");
  });

  test("no row is wider than a 240px panel", async () => {
    const host = await renderPanel(joinProject(), 240);
    await userEvent.click(
      Array.from(host.querySelectorAll("label")).find(
        (label) => label.textContent === "Page"
      ) as HTMLLabelElement
    );
    await settle();
    const { right } = host.getBoundingClientRect();
    const controls = host.querySelectorAll("[data-organizeos-control]");
    expect(controls).toHaveLength(4);
    const overflowing = Array.from(controls)
      .flatMap((control) => Array.from(control.querySelectorAll("*")))
      .filter((element) => element.getBoundingClientRect().right > right + 0.5);
    expect(
      overflowing.map((element) => element.outerHTML.slice(0, 80))
    ).toEqual([]);
  });
});

// fork PR 3 (plan 2026-11-15-builder-forms-fork-p3, Task 7, P6 to P8)
describe("the Join Form's Fields", () => {
  const siteMembership = {
    ...membershipForm,
    id: "71000000-0000-4000-8000-000000000007",
    name: "Home: Member signup",
    site: true,
    fields: [
      { name: "name", label: "Full name", type: "text", required: true },
      { name: "email", label: "Email", type: "email", required: true },
    ],
  };
  const membershipCatalog = {
    fields: [
      {
        key: "email",
        label: "Email",
        type: "email",
        locked: true,
        custom: false,
      },
      {
        key: "name",
        label: "Full name",
        type: "text",
        locked: true,
        custom: false,
      },
      {
        key: "phone",
        label: "Phone",
        type: "phone",
        locked: false,
        custom: false,
      },
      {
        key: "address_line1",
        label: "Address",
        type: "text",
        locked: false,
        custom: false,
      },
      {
        key: "cf_1",
        label: "Shirt size",
        type: "text",
        locked: false,
        custom: true,
      },
    ],
    lists: [],
  };
  const withData = (rootId: string, body: object) => {
    $dataSources.set(
      new Map($dataSources.get()).set("forms-variable", {
        type: "variable",
        id: "forms-variable",
        scopeInstanceId: rootId,
        name: "Forms",
        value: { type: "json", value: body },
      })
    );
  };
  /** A marked Join Form on its site membership form, as the insert leaves it. */
  const markedJoin = () => {
    const rootId = setProject(
      organizeosTemplates.JoinForm.template,
      siteMembership.id
    );
    withData(rootId, { data: [...formsBody.data, siteMembership] });
    const props = new Map($props.get());
    props.set("mark", {
      id: "mark",
      instanceId: rootId,
      name: "siteForm",
      type: "string",
      value: "membership",
    });
    $props.set(props);
    $organizeosSite.set({ ...$organizeosSite.get()!, siteFormsEnabled: true });
    getFormsCatalog.mockResolvedValue({ ok: true, value: membershipCatalog });
    return rootId;
  };
  const partRows = (host: HTMLElement) =>
    Array.from(host.querySelectorAll("[data-join-part]"));
  const warningOf = (host: HTMLElement) =>
    host.querySelector("[data-signup-warning]")?.textContent;
  const removePart = (component: string) => {
    const part = fieldlessOf(component);
    const instances = new Map($instances.get());
    for (const instance of instances.values()) {
      instances.set(instance.id, {
        ...instance,
        children: instance.children.filter(
          (child) => child.type !== "id" || child.value !== part.id
        ),
      });
    }
    instances.delete(part.id);
    act(() => $instances.set(instances));
  };
  const fieldlessOf = (component: string) =>
    [...$instances.get().values()].find(
      (instance) => instance.component === `${ns}:${component}`
    ) as Instance;

  test("a marked Join Form lists Full name and Email, locked, then Password and Terms with a lock and nothing else", async () => {
    const host = await renderPanel(markedJoin());
    const rows = Array.from(host.querySelectorAll("[data-site-field]"));
    expect(rows.map((row) => row.getAttribute("data-site-field"))).toEqual([
      "name",
      "email",
    ]);
    for (const row of rows) {
      expect(row.querySelector('[aria-label="Locked"]')).not.toBeNull();
    }
    expect(partRows(host).map((row) => row.textContent)).toEqual([
      "Password",
      "Terms",
    ]);
    for (const row of partRows(host)) {
      expect(row.querySelector('[aria-label="Locked"]')).not.toBeNull();
      expect(row.querySelectorAll("button")).toHaveLength(0);
      expect(row.querySelector("svg[aria-hidden]")).toBeNull();
    }
    expect(warningOf(host)).toBeUndefined();
  });

  test("deleting Terms shows a + and Missing: Terms; the + puts one line back under the Submit Button, one undo", async () => {
    const host = await renderPanel(markedJoin());
    removePart("TermsLine");
    await settle();
    expect(warningOf(host)).toBe("Missing: Terms");
    const add = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Add Terms"]'
    );
    expect(add).not.toBeNull();
    const depth = serverSyncStore.transactionManager.currentStack.length;
    await act(async () => add?.click());
    await settle();
    const content = [...$instances.get().values()].find(
      (instance) => instance.label === "Form Content"
    ) as Instance;
    const components = content.children.map(
      (child) => $instances.get().get(child.value)?.component
    );
    expect(
      components.filter((name) => name === `${ns}:TermsLine`)
    ).toHaveLength(1);
    expect(components.indexOf(`${ns}:TermsLine`)).toBe(
      components.indexOf(`${ns}:SubmitButton`) + 1
    );
    expect(serverSyncStore.transactionManager.currentStack.length).toBe(
      depth + 1
    );
    expect(warningOf(host)).toBeUndefined();
  });

  test("deleting Password shows Add Password and Missing: Password", async () => {
    const host = await renderPanel(markedJoin());
    removePart("PasswordField");
    await settle();
    expect(warningOf(host)).toBe("Missing: Password");
    expect(
      host.querySelector('button[aria-label="Add Password"]')
    ).not.toBeNull();
  });

  test("removing the Full name Field gives Missing: Full name", async () => {
    const rootId = markedJoin();
    const host = await renderPanel(rootId);
    const nameField = fieldInstances().find((instance) =>
      [...$props.get().values()].some(
        (prop) =>
          prop.instanceId === instance.id &&
          prop.name === "field" &&
          prop.value === "name"
      )
    ) as Instance;
    const instances = new Map($instances.get());
    for (const instance of instances.values()) {
      instances.set(instance.id, {
        ...instance,
        children: instance.children.filter(
          (child) => child.type !== "id" || child.value !== nameField.id
        ),
      });
    }
    act(() => $instances.set(instances));
    await settle();
    expect(warningOf(host)).toBe("Missing: Full name");
  });

  test("Add lists the membership catalog the root lacks, with no First or Last name", async () => {
    const host = await renderPanel(markedJoin());
    await userEvent.click(
      host.querySelector('button[aria-label="Add field"]') as HTMLElement
    );
    const items = Array.from(
      document.querySelectorAll('[role="menuitem"]'),
      (item) => item.textContent
    );
    expect(items).toEqual(["Phone", "Address", "Shirt size"]);
    await userEvent.keyboard("{Escape}");
  });

  test("Lists, Confirm by email and Notify draw nothing for a Join Form", async () => {
    listDoorForms.mockResolvedValue({ ok: true, value: [] });
    const host = await renderPanel(markedJoin());
    const labels = Array.from(
      host.querySelectorAll("label"),
      (label) => label.textContent
    );
    for (const label of ["Lists", "Confirm by email", "Notify"]) {
      expect(labels).not.toContain(label);
    }
  });

  test("an unmarked Join Form on the CRM membership form lists Email, Password, Full name and Terms, locked while there", async () => {
    const rootId = setProject(
      organizeosTemplates.JoinForm.template,
      membershipForm.id
    );
    const host = await renderPanel(rootId);
    const labels = Array.from(host.querySelectorAll("label"))
      .map((label) => label.textContent)
      .filter((label) =>
        ["Email", "Password", "Full name", "Terms"].includes(label ?? "")
      );
    expect(labels).toEqual(["Email", "Password", "Full name", "Terms"]);
    for (const label of labels) {
      const box = checkbox(host, label as string);
      expect(box?.disabled, label as string).toBe(true);
      expect(box?.getAttribute("data-state")).toBe("checked");
    }
    // a deleted Terms line unchecks its row, which checking puts back
    removePart("TermsLine");
    await settle();
    expect(warningOf(host)).toBe("Missing: Terms");
    const terms = checkbox(host, "Terms");
    expect(terms?.disabled).toBe(false);
    await userEvent.click(terms as HTMLElement);
    await settle();
    expect(fieldlessOf("TermsLine")).toBeDefined();
    expect(checkbox(host, "Terms")?.getAttribute("data-state")).toBe("checked");
  });

  test("Missing: Email first, and No form with no record", async () => {
    const rootId = setProject(
      organizeosTemplates.JoinForm.template,
      membershipForm.id
    );
    const host = await renderPanel(rootId);
    const emailField = fieldInstances().find((instance) =>
      [...$props.get().values()].some(
        (prop) =>
          prop.instanceId === instance.id &&
          prop.name === "field" &&
          prop.value === "email"
      )
    ) as Instance;
    const instances = new Map($instances.get());
    for (const instance of instances.values()) {
      instances.set(instance.id, {
        ...instance,
        children: instance.children.filter(
          (child) => child.type !== "id" || child.value !== emailField.id
        ),
      });
    }
    act(() => $instances.set(instances));
    removePart("TermsLine");
    await settle();
    expect(warningOf(host)).toBe("Missing: Email");
    act(() => root?.unmount());
    container?.remove();
    const noRecord = setProject(organizeosTemplates.JoinForm.template, "");
    const second = await renderPanel(noRecord);
    expect(warningOf(second)).toBe("No form");
  });

  test("on a marked root, a pasted Field keyed password shows Not in form: password", async () => {
    const rootId = markedJoin();
    const host = await renderPanel(rootId);
    // a Field keyed password, as a paste brings it
    await act(async () => {
      await addSignupField(rootId, {
        name: "password",
        label: "Password",
        type: "text",
        required: false,
        options: null,
      });
    });
    await settle();
    expect(fieldNames()).toEqual(["name", "email", "password"]);
    expect(warningOf(host)).toBe("Not in form: password");
  });
});
