import { beforeEach, describe, expect, test, vi } from "vitest";
import { enableMapSet } from "immer";
import type { Project } from "@webstudio-is/project";
import { createDefaultPages } from "@webstudio-is/project-build";
import { Parameter, renderData, ws } from "@webstudio-is/template";
import * as defaultMetas from "@webstudio-is/sdk-components-react/metas";
import {
  type Instance,
  coreMetas,
  decodeDataVariableId,
} from "@webstudio-is/sdk";
import * as organizeosMetas from "@organizeos/site-components/metas";
import * as organizeosTemplates from "@organizeos/site-components/templates";
import { $, organizeos } from "@organizeos/site-components/site-templates";
import {
  $organizeosSite,
  $registeredComponentMetas,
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
import { emitCommand } from "~/builder/shared/commands";
import { executeRuntimeMutation } from "~/shared/instance-utils/data";

// OrganizeOS fork: the two-step forms' writes and warnings (two-step forms
// plan, Fork 1, Task 5: P14, P15, P16, P17, P18, F1, F6, F7, F10).

const { toastError, createSiteForm } = vi.hoisted(() => ({
  toastError: vi.fn(),
  createSiteForm: vi.fn(),
}));
vi.mock("~/shared/builder-api", () => ({
  builderApi: { toast: { error: toastError, info: vi.fn() } },
}));
vi.mock("./forms-api", () => ({ createSiteForm, getFormsAccess: vi.fn() }));

import {
  changeSignupForm,
  getSignupWarning,
  listRootFields,
  restoreJoinPart,
} from "./signup-fields";
import {
  addCatalogField,
  fieldsDifferElsewhere,
  pointAtNewSiteForm,
  siteFieldRows,
} from "./site-forms";
import { moveSiteFieldToStep, rootStepsOf, setFormSteps } from "./form-steps";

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
const FORM_ID = "51000000-0000-4000-8000-000000000001";

const setProject = (body: JSX.Element) => {
  const data = renderData(body);
  $instances.set(data.instances);
  $props.set(data.props);
  $breakpoints.set(data.breakpoints);
  $styles.set(data.styles);
  $styleSources.set(data.styleSources);
  $styleSourceSelections.set(data.styleSourceSelections);
  $assets.set(new Map());
  $resources.set(new Map());
  $dataSources.set(data.dataSources);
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
    manageUrl: "https://app.example.org/riverside/website",
    platformUrl: "https://app.example.org",
    blocksEnabled: true,
    siteFormsEnabled: true,
  });
  const roots = [...$instances.get().values()].filter(
    (instance) =>
      instance.component === `${ns}:SignupForm` ||
      instance.component === `${ns}:JoinForm`
  );
  selectInstance([roots[0].id, "bodyId"]);
  return roots.map((root) => root.id);
};

const place = (template: JSX.Element) =>
  setProject(<$.Body ws:id="bodyId">{template}</$.Body>)[0];

const fieldKeyOf = (id: string) =>
  [...$props.get().values()].find(
    (prop) => prop.instanceId === id && prop.name === "field"
  )?.value;

const textOf = (instance: Instance) =>
  instance.children
    .map((child) => (child.type === "text" ? child.value : ""))
    .join("");

/** A child as the tests name it. */
const nameOf = (id: string): unknown => {
  const instance = $instances.get().get(id) as Instance;
  const short = instance.component.replace(`${ns}:`, "");
  if (short === "Field") {
    return `Field:${fieldKeyOf(id)}`;
  }
  if (short === "SubmitButton") {
    return `Button:${textOf(instance)}`;
  }
  if (short === "FormStep") {
    return { [instance.label ?? "Form Step"]: childrenOf(id) };
  }
  if (short === "PasswordField" || short === "TermsLine") {
    return short;
  }
  return instance.label ?? instance.tag ?? short;
};

const childrenOf = (id: string): unknown[] =>
  ($instances.get().get(id)?.children ?? []).flatMap((child) =>
    child.type === "id" ? [nameOf(child.value)] : []
  );

const contentOf = (rootId: string) => {
  const content = ($instances.get().get(rootId)?.children ?? []).flatMap(
    (child) => {
      const instance =
        child.type === "id" ? $instances.get().get(child.value) : undefined;
      return instance?.label === "Form Content" ? [instance.id] : [];
    }
  )[0];
  return childrenOf(content ?? rootId);
};

const snapshot = () => ({
  instances: structuredClone($instances.get()),
  props: structuredClone($props.get()),
  dataSources: structuredClone($dataSources.get()),
});

const stepVariable = (rootId: string) =>
  [...$dataSources.get().values()].find(
    (dataSource) =>
      dataSource.scopeInstanceId === rootId && dataSource.name === "formStep"
  );

const stepProp = (rootId: string) =>
  [...$props.get().values()].find(
    (prop) => prop.instanceId === rootId && prop.name === "step"
  );

const cards = [
  {
    label: "Signup Form",
    template: () => organizeosTemplates.SignupForm.template,
    two: [
      "h2",
      {
        "Step 1": ["Field:email", "Button:Next", "Step note"],
      },
      { "Step 2": ["Field:first_name", "Button:Sign up"] },
      "Error",
    ],
    one: ["h2", "Field:email", "Field:first_name", "Button:Sign up", "Error"],
  },
  {
    label: "Signup Form, inline",
    template: () => organizeosTemplates.SignupFormInline.template,
    two: [
      { "Step 1": ["Field:email", "Button:Next", "Step note"] },
      { "Step 2": ["Button:Sign up"] },
      "Error",
    ],
    one: ["Field:email", "Button:Sign up", "Error"],
  },
  {
    label: "Email & SMS updates",
    template: () => organizeosTemplates.SignupFormCard.template,
    two: [
      {
        "Step 1": ["Field:email", "Button:Next", "Step note"],
      },
      {
        "Step 2": ["Field:first_name", "Field:last_name", "Button:Sign up"],
      },
      "Error",
    ],
    // One keeps the order the steps had: Email first
    one: [
      "Field:email",
      "Field:first_name",
      "Field:last_name",
      "Button:Sign up",
      "Error",
    ],
  },
  {
    label: "Member signup",
    template: () => organizeosTemplates.JoinForm.template,
    two: [
      {
        "Step 1": ["Field:email", "Button:Next", "TermsLine"],
      },
      { "Step 2": ["Field:name", "PasswordField", "Button:Join"] },
      "Error",
    ],
    one: [
      "Field:email",
      "TermsLine",
      "Field:name",
      "PasswordField",
      "Button:Join",
      "Error",
    ],
  },
];

beforeEach(() => {
  toastError.mockClear();
  createSiteForm.mockReset();
});

describe("setFormSteps", () => {
  test.each(cards)(
    "$label: Two wraps in one undo, and binds step to a new formStep",
    async ({ template, two }) => {
      const rootId = place(template());
      const before = snapshot();
      expect(await setFormSteps(rootId, 2)).toBe(true);
      expect(contentOf(rootId)).toEqual(two);
      const variable = stepVariable(rootId);
      expect(variable).toMatchObject({
        type: "variable",
        name: "formStep",
        scopeInstanceId: rootId,
        value: { type: "number", value: 1 },
      });
      const prop = stepProp(rootId);
      expect(prop?.type).toBe("expression");
      expect(
        prop?.type === "expression"
          ? decodeDataVariableId(prop.value)
          : undefined
      ).toBe(variable?.id);
      expect(rootStepsOf(rootId, $instances.get(), $props.get())).toMatchObject(
        { twoStep: true, variableId: variable?.id }
      );
      emitCommand("undo");
      expect(snapshot()).toEqual(before);
    }
  );

  test.each(cards)(
    "$label: One after Two unwraps in order, keeps step 2's button, deletes step and formStep",
    async ({ template, one }) => {
      const rootId = place(template());
      await setFormSteps(rootId, 2);
      const two = snapshot();
      expect(await setFormSteps(rootId, 1)).toBe(true);
      expect(contentOf(rootId)).toEqual(one);
      expect(stepProp(rootId)).toBeUndefined();
      expect(stepVariable(rootId)).toBeUndefined();
      expect(rootStepsOf(rootId, $instances.get(), $props.get())).toMatchObject(
        { twoStep: false, hasSteps: false }
      );
      emitCommand("undo");
      expect(snapshot()).toEqual(two);
    }
  );

  const withDesignerParts = () => (
    <organizeos.SignupForm>
      <$.Box ws:label="Form Content">
        <$.Heading>Join</$.Heading>
        <organizeos.Field field="email" />
        <$.Box ws:label="Divider" />
        <$.Text>Between</$.Text>
        <organizeos.Field field="phone" />
        <organizeos.SubmitButton>Send</organizeos.SubmitButton>
        <$.Text>After</$.Text>
      </$.Box>
    </organizeos.SignupForm>
  );

  test("Two carries every element between the first Field and the button; One puts them back", async () => {
    const rootId = place(withDesignerParts());
    await setFormSteps(rootId, 2);
    expect(contentOf(rootId)).toEqual([
      "Heading",
      {
        "Step 1": [
          "Field:email",
          "Divider",
          "Text",
          "Button:Next",
          "Step note",
        ],
      },
      { "Step 2": ["Field:phone", "Button:Send"] },
      "Text",
    ]);
    await setFormSteps(rootId, 1);
    expect(contentOf(rootId)).toEqual([
      "Heading",
      "Field:email",
      "Divider",
      "Text",
      "Field:phone",
      "Button:Send",
      "Text",
    ]);
  });

  test("the step note is a line of text under Next; One deletes it from either step, and a Join Form gets none", async () => {
    const rootId = place(withDesignerParts());
    await setFormSteps(rootId, 2);
    const notes = () =>
      [...$instances.get().values()].filter(
        (instance) => instance.label === "Step note"
      );
    expect(notes()).toHaveLength(1);
    expect(notes()[0]).toMatchObject({ component: "ws:element", tag: "p" });
    expect(textOf(notes()[0])).toBe("Your email is saved when you continue.");
    // moved to step 2 by the designer: One still deletes it
    const { stepTwo } = rootStepsOf(rootId, $instances.get(), $props.get());
    const noteId = notes()[0].id;
    const moved = structuredClone($instances.get());
    for (const instance of moved.values()) {
      instance.children = instance.children.filter(
        (child) => child.type !== "id" || child.value !== noteId
      );
    }
    moved.get(stepTwo as string)?.children.push({ type: "id", value: noteId });
    $instances.set(moved);
    await setFormSteps(rootId, 1);
    expect(notes()).toHaveLength(0);

    const joinId = place(organizeosTemplates.JoinForm.template);
    await setFormSteps(joinId, 2);
    expect(notes()).toHaveLength(0);
  });

  test("Two keeps the first Field on step 1 when none is keyed email", async () => {
    const rootId = place(
      <organizeos.SignupForm>
        <$.Box ws:label="Form Content">
          <organizeos.Field field="first_name" />
          <organizeos.Field field="phone" />
          <organizeos.SubmitButton>Send</organizeos.SubmitButton>
        </$.Box>
      </organizeos.SignupForm>
    );
    await setFormSteps(rootId, 2);
    expect(contentOf(rootId)).toEqual([
      { "Step 1": ["Field:first_name", "Button:Next", "Step note"] },
      { "Step 2": ["Field:phone", "Button:Send"] },
    ]);
  });

  test("Two on a two-step root changes nothing; on a root with a lone Form Step it unwraps first", async () => {
    const rootId = place(withDesignerParts());
    await setFormSteps(rootId, 2);
    const two = snapshot();
    expect(await setFormSteps(rootId, 2)).toBe(true);
    expect(snapshot()).toEqual(two);
    const lone = place(
      <organizeos.SignupForm>
        <$.Box ws:label="Form Content">
          <organizeos.FormStep ws:label="Step 1" step={1}>
            <organizeos.Field field="email" />
            <organizeos.SubmitButton>Send</organizeos.SubmitButton>
          </organizeos.FormStep>
        </$.Box>
      </organizeos.SignupForm>
    );
    await setFormSteps(lone, 2);
    expect(contentOf(lone)).toEqual([
      { "Step 1": ["Field:email", "Button:Next", "Step note"] },
      { "Step 2": ["Button:Send"] },
    ]);
  });

  test("One when a step's button was deleted keeps the other's", async () => {
    const rootId = place(withDesignerParts());
    await setFormSteps(rootId, 2);
    const { stepTwo } = rootStepsOf(rootId, $instances.get(), $props.get());
    const instances = new Map($instances.get());
    const step = instances.get(stepTwo as string) as Instance;
    instances.set(step.id, { ...step, children: [] });
    $instances.set(instances);
    await setFormSteps(rootId, 1);
    expect(contentOf(rootId)).toEqual([
      "Heading",
      "Field:email",
      "Divider",
      "Text",
      "Button:Next",
      "Text",
    ]);
  });

  test("a root without a Field or a button is refused, writing nothing", async () => {
    const rootId = place(
      <organizeos.SignupForm>
        <$.Box ws:label="Form Content">
          <organizeos.Field field="email" />
        </$.Box>
      </organizeos.SignupForm>
    );
    const before = snapshot();
    expect(await setFormSteps(rootId, 2)).toBe(false);
    expect(toastError).toHaveBeenCalledWith(
      "Two steps need a Field and a Submit Button."
    );
    expect(snapshot()).toEqual(before);
  });

  test("never in content mode", async () => {
    const rootId = place(withDesignerParts());
    const before = snapshot();
    $builderMode.set("content");
    $authPermit.set("edit");
    expect(await setFormSteps(rootId, 2)).toBe(false);
    expect(snapshot()).toEqual(before);
  });

  test("a two-step root inside a Collection item wraps, its variable scoped to it", async () => {
    const item = new Parameter("item");
    setProject(
      <$.Body ws:id="bodyId">
        <ws.collection ws:id="list" data={[{ id: 1 }, { id: 2 }]} item={item}>
          <organizeos.SignupForm ws:id="inItem">
            <$.Box ws:label="Form Content">
              <organizeos.Field field="email" />
              <organizeos.SubmitButton>Send</organizeos.SubmitButton>
            </$.Box>
          </organizeos.SignupForm>
        </ws.collection>
      </$.Body>
    );
    expect(await setFormSteps("inItem", 2)).toBe(true);
    expect(contentOf("inItem")).toEqual([
      { "Step 1": ["Field:email", "Button:Next", "Step note"] },
      { "Step 2": ["Button:Send"] },
    ]);
    expect(stepVariable("inItem")?.scopeInstanceId).toBe("inItem");
  });
});

describe("a two-step root copied", () => {
  test("the copy reads a formStep of its own, and holds its own steps", async () => {
    const rootId = place(organizeosTemplates.SignupFormCard.template);
    await setFormSteps(rootId, 2);
    const result = executeRuntimeMutation({
      id: "instances.clone",
      input: { sourceInstanceId: rootId, targetParentInstanceId: "bodyId" },
      context: { allowLegacyContentModelWarnings: true },
    });
    const copyId = result?.result.instanceId as string;
    expect(copyId).not.toBe(rootId);
    const own = stepVariable(rootId);
    const copied = stepVariable(copyId);
    expect(copied?.id).toBeDefined();
    expect(copied?.id).not.toBe(own?.id);
    const prop = stepProp(copyId);
    expect(
      prop?.type === "expression" ? decodeDataVariableId(prop.value) : undefined
    ).toBe(copied?.id);
    expect(contentOf(copyId)).toEqual(contentOf(rootId));
    expect(rootStepsOf(copyId, $instances.get(), $props.get()).twoStep).toBe(
      true
    );
  });
});

describe("the Fields list on a two-step root", () => {
  const twoStepRoot = async (keys: string[] = ["email", "first_name"]) => {
    const rootId = place(
      <organizeos.SignupForm>
        <$.Box ws:label="Form Content">
          {keys.map((key) => (
            <organizeos.Field key={key} field={key} />
          ))}
          <organizeos.SubmitButton>Sign up</organizeos.SubmitButton>
        </$.Box>
      </organizeos.SignupForm>
    );
    await setFormSteps(rootId, 2);
    // Two leaves Email alone on step 1: these tests start from every Field
    // on step 1
    for (const key of keys) {
      if (key !== "email") {
        await moveSiteFieldToStep(rootId, key, 1);
      }
    }
    return rootId;
  };

  test("a row moved into an empty step 2 lands before its button; one undo", async () => {
    const rootId = await twoStepRoot();
    const before = snapshot();
    expect(await moveSiteFieldToStep(rootId, "first_name", 2)).toBe(true);
    expect(contentOf(rootId)).toEqual([
      { "Step 1": ["Field:email", "Button:Next", "Step note"] },
      { "Step 2": ["Field:first_name", "Button:Sign up"] },
    ]);
    expect(siteFieldRows(rootId, undefined)).toMatchObject([
      { key: "email" },
      { key: "first_name", step: 2 },
    ]);
    emitCommand("undo");
    expect(snapshot()).toEqual(before);
  });

  test("a row lands before the next row's Field, else after the step's last Field", async () => {
    const rootId = await twoStepRoot(["email", "first_name", "phone", "zip"]);
    await moveSiteFieldToStep(rootId, "zip", 2);
    await moveSiteFieldToStep(rootId, "phone", 2, "zip");
    await moveSiteFieldToStep(rootId, "first_name", 2);
    expect(contentOf(rootId)).toEqual([
      { "Step 1": ["Field:email", "Button:Next", "Step note"] },
      {
        "Step 2": [
          "Field:phone",
          "Field:zip",
          "Field:first_name",
          "Button:Sign up",
        ],
      },
    ]);
    // within a step, freely
    await moveSiteFieldToStep(rootId, "first_name", 2, "phone");
    expect(contentOf(rootId)[1]).toEqual({
      "Step 2": [
        "Field:first_name",
        "Field:phone",
        "Field:zip",
        "Button:Sign up",
      ],
    });
  });

  test("Email never moves to step 2", async () => {
    const rootId = await twoStepRoot();
    const before = snapshot();
    expect(await moveSiteFieldToStep(rootId, "email", 2)).toBe(false);
    expect(snapshot()).toEqual(before);
  });

  test("an SMS opt-in never lands on an earlier step than Phone, whichever is dragged", async () => {
    const rootId = await twoStepRoot(["email", "phone", "sms_opt_in"]);
    const smsKeys = ["sms_opt_in"];
    // Phone dragged past the divider while the opt-in stays on step 1
    expect(
      await moveSiteFieldToStep(rootId, "phone", 2, undefined, { smsKeys })
    ).toBe(false);
    // both on step 2, then the opt-in dragged back to step 1
    expect(
      await moveSiteFieldToStep(rootId, "sms_opt_in", 2, undefined, {
        smsKeys,
      })
    ).toBe(true);
    expect(
      await moveSiteFieldToStep(rootId, "phone", 2, "sms_opt_in", { smsKeys })
    ).toBe(true);
    expect(
      await moveSiteFieldToStep(rootId, "sms_opt_in", 1, undefined, {
        smsKeys,
      })
    ).toBe(false);
    expect(contentOf(rootId)[1]).toEqual({
      "Step 2": ["Field:phone", "Field:sms_opt_in", "Button:Sign up"],
    });
  });

  test("Add puts a field at the end of step 2; a restored Email goes to step 1", async () => {
    const rootId = await twoStepRoot(["first_name", "email"]);
    await moveSiteFieldToStep(rootId, "first_name", 2);
    await addCatalogField(rootId, {
      key: "phone",
      label: "Phone",
      type: "phone",
      locked: false,
      custom: false,
    });
    expect(contentOf(rootId)).toEqual([
      { "Step 1": ["Field:email", "Button:Next", "Step note"] },
      { "Step 2": ["Field:first_name", "Field:phone", "Button:Sign up"] },
    ]);
  });

  test("New form's F3 sends step 2 for step-2 keys only", async () => {
    const rootId = await twoStepRoot(["email", "first_name", "phone"]);
    await moveSiteFieldToStep(rootId, "phone", 2);
    createSiteForm.mockResolvedValue({ ok: false, error: "unavailable" });
    await pointAtNewSiteForm(rootId, "contact-signup");
    expect(createSiteForm.mock.calls[0][1].fields).toEqual([
      { key: "email", required: false },
      { key: "first_name", required: false },
      { key: "phone", required: false, step: 2 },
    ]);
  });

  test("Fields differ on another page for a step difference alone", async () => {
    const tree = (id: string) => (
      <organizeos.SignupForm
        ws:id={id}
        siteForm="contact-signup"
        record={FORM_ID}
      >
        <$.Box ws:label="Form Content">
          <organizeos.Field field="email" />
          <organizeos.Field field="phone" />
          <organizeos.SubmitButton>Sign up</organizeos.SubmitButton>
        </$.Box>
      </organizeos.SignupForm>
    );
    setProject(
      <$.Body ws:id="bodyId">
        {tree("a")}
        {tree("b")}
      </$.Body>
    );
    expect(fieldsDifferElsewhere("a")).toBe(false);
    // Two puts Phone on step 2
    await setFormSteps("b", 2);
    expect(fieldsDifferElsewhere("a")).toBe(true);
    await moveSiteFieldToStep("b", "phone", 1);
    expect(fieldsDifferElsewhere("a")).toBe(false);
  });

  test("a Form change to a CRM form unwraps in the same write", async () => {
    const rootId = await twoStepRoot();
    await moveSiteFieldToStep(rootId, "first_name", 2);
    const before = snapshot();
    expect(await changeSignupForm(rootId, "crm-form", [])).toBe(true);
    expect(contentOf(rootId)).toEqual([
      "Field:email",
      "Field:first_name",
      "Button:Sign up",
    ]);
    expect(stepProp(rootId)).toBeUndefined();
    emitCommand("undo");
    expect(snapshot()).toEqual(before);
  });

  test("a Join Form's Password restores into step 2, its Terms line into step 1", async () => {
    const rootId = place(organizeosTemplates.JoinForm.template);
    await setFormSteps(rootId, 2);
    const ids = [...$instances.get().values()]
      .filter(
        (instance) =>
          instance.component === `${ns}:PasswordField` ||
          instance.component === `${ns}:TermsLine`
      )
      .map((instance) => instance.id);
    const instances = new Map($instances.get());
    for (const instance of instances.values()) {
      instances.set(instance.id, {
        ...instance,
        children: instance.children.filter(
          (child) => child.type !== "id" || ids.includes(child.value) === false
        ),
      });
    }
    $instances.set(instances);
    await restoreJoinPart(rootId, "password");
    await restoreJoinPart(rootId, "terms");
    expect(contentOf(rootId)).toEqual([
      {
        "Step 1": ["Field:email", "Button:Next", "TermsLine"],
      },
      { "Step 2": ["Field:name", "PasswordField", "Button:Join"] },
      "Error",
    ]);
  });
});

describe("the warning line on a two-step root", () => {
  const warningOf = (
    rootId: string,
    {
      join = false,
      stepsAllowed = true,
    }: { join?: boolean; stepsAllowed?: boolean } = {}
  ) =>
    getSignupWarning({
      nested: false,
      dataBound: true,
      data: {},
      resolution: {
        formId: FORM_ID,
        fields: [
          {
            name: "email",
            label: "Email",
            type: "email",
            required: true,
            options: null,
          },
          {
            name: "sms_opt_in",
            label: "SMS",
            type: "checkbox",
            required: false,
            options: null,
            consent: "sms",
          },
        ],
        unavailable: undefined,
        site: true,
        join,
      },
      rootFields: listRootFields(rootId, $instances.get(), $props.get()),
      failedLoads: false,
      siteForm: true,
      stepsAllowed,
    });

  const build = (stepOne: JSX.Element[], stepTwo: JSX.Element[]) =>
    place(
      <organizeos.SignupForm>
        <$.Box ws:label="Form Content">
          <organizeos.FormStep ws:label="Step 1" step={1}>
            {stepOne}
          </organizeos.FormStep>
          <organizeos.FormStep ws:label="Step 2" step={2}>
            {stepTwo}
          </organizeos.FormStep>
        </$.Box>
      </organizeos.SignupForm>
    );

  test("in order, after No Submit Button", () => {
    const buttonOf = (key: string) => (
      <organizeos.SubmitButton key={key}>Go</organizeos.SubmitButton>
    );
    const button = [buttonOf("only")];
    // no button at all: the shipped line first
    let rootId = build(
      [<organizeos.Field key="e" field="email" />],
      [<organizeos.Field key="p" field="phone" />]
    );
    expect(warningOf(rootId)).toBe("No Submit Button");
    rootId = build(
      [<organizeos.Field field="email" key="k0" />, buttonOf("b1")],
      [<organizeos.Field field="phone" key="k0" />, buttonOf("b1")]
    );
    expect(warningOf(rootId, { stepsAllowed: false })).toBe(
      "Steps need a site form"
    );
    expect(warningOf(rootId)).toBeUndefined();
    rootId = build(button, [
      <organizeos.Field field="email" key="k0" />,
      buttonOf("b1"),
    ]);
    expect(warningOf(rootId)).toBe("Email on step 2");
    rootId = build(
      [
        <organizeos.Field field="email" key="k0" />,
        <organizeos.PasswordField key="k1" />,
        buttonOf("b2"),
      ],
      [<organizeos.TermsLine key="k0" />, buttonOf("b1")]
    );
    expect(warningOf(rootId, { join: true })).toBe("Terms on step 2");
    rootId = build(
      [
        <organizeos.Field field="email" key="k0" />,
        <organizeos.PasswordField key="k1" />,
        <organizeos.TermsLine key="k2" />,
        buttonOf("b3"),
      ],
      button
    );
    expect(warningOf(rootId, { join: true })).toBe("Password on step 1");
    rootId = build(
      [<organizeos.Field field="email" key="k0" />, buttonOf("b1")],
      [<organizeos.Field key="p" field="phone" />]
    );
    expect(warningOf(rootId)).toBe("Step without a button");
    rootId = build(
      [
        <organizeos.Field field="email" key="k0" />,
        <organizeos.Field field="sms_opt_in" key="k1" />,
        buttonOf("b2"),
      ],
      [<organizeos.Field field="phone" key="k0" />, buttonOf("b1")]
    );
    expect(warningOf(rootId)).toBe("SMS opt-in before Phone");
    rootId = build(
      [<organizeos.Field field="email" key="k0" />, buttonOf("b1")],
      button
    );
    expect(warningOf(rootId)).toBe("Step 2 is empty");
  });
});
