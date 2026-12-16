import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { userEvent } from "@vitest/browser/context";
import { enableMapSet } from "immer";
import { TooltipProvider } from "@webstudio-is/design-system";
import type { Project } from "@webstudio-is/project";
import { createDefaultPages } from "@webstudio-is/project-build";
import { renderData } from "@webstudio-is/template";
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

// OrganizeOS fork: the Steps and Show rows and the Fields list's Step 2
// divider (two-step forms plan, Fork 1, Task 6: P5, P14, P15, F6, F11).

const { getFormsCatalog, getFormsAccess, listDoorForms } = vi.hoisted(() => ({
  getFormsCatalog: vi.fn(),
  getFormsAccess: vi.fn(),
  listDoorForms: vi.fn(),
}));
vi.mock("~/builder/features/organizeos-panel/forms-api", () => ({
  getFormsCatalog,
  getFormsAccess,
  createSiteForm: vi.fn(),
  listDoorForms,
  saveFormSettings: vi.fn(),
}));
vi.mock("~/shared/builder-api", () => ({
  builderApi: { toast: { error: vi.fn(), info: vi.fn() } },
}));
import { resetDoorForms } from "~/builder/features/organizeos-panel/form-settings";
import {
  rootStepsOf,
  setFormSteps,
} from "~/builder/features/organizeos-panel/form-steps";
import { getOrganizeosControl } from "./organizeos-controls";
import { stepRowsOf } from "./organizeos-steps";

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
const updatesForm = formsBody.data[4];
const contactForm = formsBody.data[1];
const crmNewsletter = formsBody.data[0];
const membershipSiteForm = formsBody.data[6];

class FakeResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

let root: Root | undefined;
let container: HTMLElement | undefined;

const settle = () =>
  act(async () => {
    for (let turn = 0; turn < 5; turn += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  });

/** A card whose `data` is bound to the Forms body, on `record`, marked `mark`. */
const setProject = ({
  template = organizeosTemplates.SignupFormCard.template,
  record = updatesForm.id,
  mark = "contact-signup" as string | undefined,
  siteFormsEnabled = true,
} = {}) => {
  const data = renderData(<$.Body ws:id="bodyId">{template}</$.Body>);
  const formRoot = [...data.instances.values()].find(
    (instance) =>
      instance.component === `${ns}:SignupForm` ||
      instance.component === `${ns}:JoinForm`
  ) as Instance;
  const props = new Map(data.props);
  const added: Prop[] = [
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
  ];
  if (mark !== undefined) {
    added.push({
      id: "mark-prop",
      instanceId: formRoot.id,
      name: "siteForm",
      type: "string",
      value: mark,
    });
  }
  for (const prop of added) {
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
    subdomain: "riverside",
    manageUrl: "https://app.example.org/dashboard",
    platformUrl: "https://app.example.org",
    blocksEnabled: true,
    siteFormsEnabled,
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

const stepsRow = (host: HTMLElement) =>
  host.querySelector<HTMLElement>('[data-organizeos-control="signup-steps"]');

const buttonNamed = (host: HTMLElement, text: string) =>
  Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find(
    (button) => button.textContent === text
  );

/** A leaf text's place in the panel, to read the rows' order. */
const positionOf = (host: HTMLElement, label: string) => {
  const all = Array.from(host.querySelectorAll("*"));
  // Show is the Steps row's own: another "Show" may sit elsewhere
  const scope = label === "Show" ? stepsRow(host) : host;
  const found = Array.from(scope?.querySelectorAll("*") ?? []).find(
    (element) => element.children.length === 0 && element.textContent === label
  );
  return found === undefined ? -1 : all.indexOf(found);
};

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  resetDoorForms();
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

describe("the Steps and Show rows", () => {
  test("rows read Form, Steps, State, Fields, After submit; Two adds Show after Steps", async () => {
    const rootId = setProject();
    const host = await renderPanel(rootId);
    const order = (labels: string[]) =>
      labels.map((label) => positionOf(host, label));
    const one = order(["Form", "Steps", "State", "Fields", "After submit"]);
    expect(one.every((position) => position >= 0)).toBe(true);
    expect([...one].sort((a, b) => a - b)).toEqual(one);
    expect(stepsRow(host)?.textContent).not.toContain("Show");
    // options, not explanations: the row is its label and its choices
    expect(stepsRow(host)?.textContent).toBe("StepsOneTwo");

    await userEvent.click(buttonNamed(host, "Two") as HTMLElement);
    await settle();
    expect(rootStepsOf(rootId, $instances.get(), $props.get()).twoStep).toBe(
      true
    );
    const two = order(["Steps", "Show", "State", "Fields"]);
    expect(two.every((position) => position >= 0)).toBe(true);
    expect([...two].sort((a, b) => a - b)).toEqual(two);
    expect(stepsRow(host)?.textContent).toBe("StepsOneTwoShowStep 1Step 2");
  });

  test("no row is wider than a 240px panel, on one step or two", async () => {
    const rootId = setProject();
    await setFormSteps(rootId, 2);
    const host = await renderPanel(rootId, 240);
    const { right } = host.getBoundingClientRect();
    const overflowing = Array.from(
      host.querySelectorAll("[data-organizeos-control] *")
    ).filter((element) => element.getBoundingClientRect().right > right + 0.5);
    expect(
      overflowing.map((element) => element.outerHTML.slice(0, 80))
    ).toEqual([]);
  });

  test.each([
    ["Contact us", { record: contactForm.id, mark: "contact-form" }],
    ["an unmarked root", { record: crmNewsletter.id, mark: "" }],
    ["the switch off", { siteFormsEnabled: false }],
  ])("Steps is absent for %s", async (_case, options) => {
    const host = await renderPanel(setProject(options));
    expect(stepsRow(host)).toBeNull();
    expect(host.textContent).not.toContain("Steps");
    expect(
      getOrganizeosControl({
        component: `${ns}:SignupForm`,
        propName: "step",
        instanceSelector: [$instances.get().keys().next().value as string],
      })
    ).toBe("hidden");
  });

  test("a two-step root that may not be two-step offers One alone", async () => {
    const rootId = setProject();
    await setFormSteps(rootId, 2);
    const props = new Map($props.get());
    props.delete("mark-prop");
    props.set("record-prop", {
      id: "record-prop",
      instanceId: rootId,
      name: "record",
      type: "string",
      value: crmNewsletter.id,
    });
    $props.set(props);
    const host = await renderPanel(rootId);
    expect(stepsRow(host)?.textContent).toBe("StepsOneShowStep 1Step 2");
    await userEvent.click(buttonNamed(host, "One") as HTMLElement);
    await settle();
    expect(rootStepsOf(rootId, $instances.get(), $props.get()).twoStep).toBe(
      false
    );
  });

  test("not offered in content mode, where Show stays", async () => {
    const rootId = setProject();
    expect(stepRowsOf(rootId)).toEqual({ steps: ["1", "2"], show: false });
    $builderMode.set("content");
    expect(stepRowsOf(rootId)).toBeUndefined();
    $builderMode.set("design");
    await setFormSteps(rootId, 2);
    $builderMode.set("content");
    expect(stepRowsOf(rootId)).toEqual({ steps: undefined, show: true });
  });

  test("Show sets formStep on the canvas only: no prop write, no undo", async () => {
    const rootId = setProject();
    await setFormSteps(rootId, 2);
    const { variableId } = rootStepsOf(rootId, $instances.get(), $props.get());
    const props = $props.get();
    const depth = serverSyncStore.transactionManager.currentStack.length;
    const host = await renderPanel(rootId);
    await userEvent.click(buttonNamed(host, "Step 2") as HTMLElement);
    await settle();
    expect($dataSourceVariables.get().get(variableId as string)).toBe(2);
    // the root's computed step, which the canvas renders from
    expect(
      $propValuesByInstanceSelector
        .get()
        .get(getInstanceKey([rootId, "bodyId"]))
        ?.get("step")
    ).toBe(2);
    expect($props.get()).toBe(props);
    expect(serverSyncStore.transactionManager.currentStack.length).toBe(depth);
    expect(
      buttonNamed(host, "Step 2")?.getAttribute("aria-checked") ??
        buttonNamed(host, "Step 2")?.getAttribute("data-state")
    ).toMatch(/true|on/);
  });

  test("Show is read-only while step is not one variable", async () => {
    const rootId = setProject();
    await setFormSteps(rootId, 2);
    const props = new Map($props.get());
    const step = [...props.values()].find(
      (prop) => prop.instanceId === rootId && prop.name === "step"
    ) as Prop;
    props.set(step.id, { ...step, type: "number", value: 2 } as Prop);
    $props.set(props);
    const host = await renderPanel(rootId);
    const button = buttonNamed(host, "Step 1") as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    const variables = $dataSourceVariables.get();
    await userEvent.click(button, { force: true });
    expect($dataSourceVariables.get()).toBe(variables);
  });
});

describe("the Fields list on a two-step root", () => {
  test("a two-step Join Form reads Full name, Email, Terms (lock), Step 2, Password (lock)", async () => {
    getFormsCatalog.mockResolvedValue({
      ok: true,
      value: {
        fields: [
          {
            key: "name",
            label: "Full name",
            type: "text",
            locked: true,
            custom: false,
          },
          {
            key: "email",
            label: "Email",
            type: "email",
            locked: true,
            custom: false,
          },
        ],
        lists: [],
      },
    });
    const rootId = setProject({
      template: organizeosTemplates.JoinForm.template,
      record: membershipSiteForm.id,
      mark: "membership",
    });
    await setFormSteps(rootId, 2);
    const host = await renderPanel(rootId);
    const list = host.querySelector(
      '[data-organizeos-control="signup-fields"]'
    ) as HTMLElement;
    const rows = Array.from(
      list.querySelectorAll(
        "[data-site-field], [data-join-part], [data-step-divider]"
      )
    ).map((row) =>
      row.hasAttribute("data-step-divider")
        ? "Step 2"
        : `${row.querySelector("div, span")?.textContent ?? ""}${
            row.querySelector('[aria-label="Locked"]') === null ? "" : " (lock)"
          }`
    );
    expect(rows).toEqual([
      "Full name (lock)",
      "Email (lock)",
      "Terms (lock)",
      "Step 2",
      "Password (lock)",
    ]);
    // the divider is no drag handle
    expect(
      list.querySelector("[data-step-divider]")?.hasAttribute("data-id")
    ).toBe(false);
  });

  test("a one-step Join Form keeps its list, Password and Terms after it", async () => {
    const rootId = setProject({
      template: organizeosTemplates.JoinForm.template,
      record: membershipSiteForm.id,
      mark: "membership",
    });
    const host = await renderPanel(rootId);
    expect(host.querySelector("[data-step-divider]")).toBeNull();
    expect(
      Array.from(host.querySelectorAll("[data-join-part]"), (row) =>
        row.getAttribute("data-join-part")
      )
    ).toEqual(["password", "terms"]);
  });
});
