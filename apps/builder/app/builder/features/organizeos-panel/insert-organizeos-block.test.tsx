import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { enableMapSet } from "immer";
import type { Project } from "@webstudio-is/project";
import { createDefaultPages } from "@webstudio-is/project-build";
import {
  Parameter,
  expression,
  renderData,
  renderTemplate,
  ws,
} from "@webstudio-is/template";
import { lintExpression } from "@webstudio-is/expression";
import {
  isOrganizeosCatalogResourceId,
  isTreeSatisfyingContentModel,
} from "@webstudio-is/project-build/runtime";
import * as defaultMetas from "@webstudio-is/sdk-components-react/metas";
import * as radixMetas from "@webstudio-is/sdk-components-react-radix/metas";
import {
  ROOT_INSTANCE_ID,
  coreMetas,
  encodeDataSourceVariable,
  type DataSource,
  type Instance,
  type Resource,
  type ResourceRequest,
} from "@webstudio-is/sdk";
import * as organizeosMetas from "@organizeos/site-components/metas";
import * as organizeosTemplates from "@organizeos/site-components/templates";
import {
  $,
  createBlockPlacer,
  localStylesFirst,
} from "@organizeos/site-components/site-templates";
import { expressionMayRun } from "@organizeos/site-components/org-script";
import {
  $organizeosSite,
  $propValuesByInstanceSelector,
  $registeredComponentMetas,
  $selectedInstanceSelector,
  $variableValuesByInstanceSelector,
  getInstanceKey,
  registerComponentLibrary,
  selectInstance,
  subscribeResourceRequestPlan,
  subscribeResources,
} from "~/shared/nano-states";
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
import {
  $resourcesCache,
  computeResourceRequest,
  getResourceKey,
  invalidateResource,
} from "~/shared/resources";
import {
  findClosestInsertable,
  getComponentTemplateData,
  insertWebstudioComponentAt,
} from "~/shared/instance-utils/insert";
import {
  executeRuntimeMutation,
  executeStagedRuntimeMutation,
} from "~/shared/instance-utils/data";
import { instanceText } from "~/shared/copy-paste/plugin-instance";
import { commitCanvasDragDrop } from "~/canvas/shared/use-drag-drop";
import { emitCommand } from "~/builder/shared/commands";
import { buildOrgResourcePresets } from "~/shared/db/resource-presets.server";
import eventsBody from "../../../../../../packages/sdk-components-organizeos/src/__fixtures__/events.json";
import productsBody from "../../../../../../packages/sdk-components-organizeos/src/__fixtures__/products.json";
import {
  UPCOMING_EVENTS_BINDING_NAME,
  EVENTS_BINDING_NAME,
  findCatalogResources,
  getCatalogRootBindingId,
} from "~/shared/organizeos-preset-ids";
import {
  type BlockData,
  completeOrganizeosFragment,
  getOrganizeosPresetIds,
  insertOrganizeosBlock,
  organizeosBlockData,
} from "./insert-organizeos-block";
import { insertCompletedFragment } from "./staged-data";

const { toastError, toastInfo, loaderFetch } = vi.hoisted(() => ({
  toastError: vi.fn(),
  toastInfo: vi.fn(),
  // the builder's resources loader posts to /rest/resources-loader with this
  loaderFetch: vi.fn(),
}));
vi.mock("~/shared/builder-api", () => ({
  builderApi: { toast: { error: toastError, info: toastInfo } },
}));
vi.mock("~/shared/fetch.client", () => ({ fetch: loaderFetch }));
// The forms door client: a forms insert creates its site form first (Task 8)
const { getFormsAccess, createSiteForm } = vi.hoisted(() => ({
  getFormsAccess: vi.fn(),
  createSiteForm: vi.fn(),
}));
vi.mock("./forms-api", () => ({ getFormsAccess, createSiteForm }));
vi.mock("~/shared/resources", { spy: true });
// Spied, not replaced: a factory that imports the original module waits on
// itself in the browser runner (the module is in an import cycle).
vi.mock("~/shared/instance-utils/data", { spy: true });
vi.mock("~/shared/instance-utils/insert", { spy: true });
vi.mock("./staged-data", { spy: true });

// `run` goes just before the next staged transaction takes its state, after
// the completion has read the stores. Production has no such gap (the
// completion and the synchronous stage run in one task); the hook proves that
// the Resource-exists recheck reads the staged state, not the completion's.
const beforeNextTransaction = async (run: () => void) => {
  const actual = await vi.importActual<
    typeof import("~/shared/instance-utils/data")
  >("~/shared/instance-utils/data");
  const ran = { value: false };
  vi.mocked(executeStagedRuntimeMutation).mockImplementationOnce((stage) => {
    ran.value = true;
    run();
    return actual.executeStagedRuntimeMutation(stage);
  });
  return ran;
};

enableMapSet();
registerContainers();

$registeredComponentMetas.set(
  new Map(Object.entries({ ...defaultMetas, ...coreMetas }))
);
// Upstream's Radix metas, as the builder registers them: Rotating Tabs is
// built on upstream's Tabs.
registerComponentLibrary({
  namespace: "@webstudio-is/sdk-components-react-radix",
  components: {},
  metas: radixMetas,
  templates: {},
});
registerComponentLibrary({
  namespace: "@organizeos/site-components",
  components: {},
  metas: organizeosMetas,
  templates: organizeosTemplates,
});

// Test-only blocks under the namespace, to exercise the completion table
// without the real templates: a `ws:element` root (not a component of the
// namespace, like an Event List's) holding a collection and a box, each with a
// prop of its own that a bind replaces.
const eventItem = new Parameter("item");
registerComponentLibrary({
  namespace: "@organizeos/site-components",
  components: {},
  metas: {},
  templates: {
    TestEventBlock: {
      category: "hidden",
      label: "Test Event Block",
      template: (
        <ws.element ws:tag="div" ws:label="Test Event Block">
          <ws.collection
            ws:id="events"
            ws:label="Events"
            data={[{ title: "made by the template" }]}
            item={eventItem}
          >
            <ws.element ws:tag="p" ws:label="Item">
              {expression`${eventItem}.title`}
            </ws.element>
          </ws.collection>
          <ws.element
            ws:tag="p"
            ws:id="empty"
            ws:label="Empty"
            ws:show={false}
          />
        </ws.element>
      ),
    },
    TestPlainBlock: {
      category: "hidden",
      label: "Test Plain Block",
      template: <ws.element ws:tag="section" ws:label="Test Plain Block" />,
    },
  },
});

const signupForm = "@organizeos/site-components:SignupForm";
const testBlock = "@organizeos/site-components:TestEventBlock";
const plainBlock = "@organizeos/site-components:TestPlainBlock";
const projectId = "project-1";
const refusal =
  "Cannot add Signup Form: this site's link to your organization's data was removed or changed. Contact OrganizeOS support to restore it.";
const notOnAllowlist =
  "Cannot add Signup Form: OrganizeOS blocks are not available for this site yet.";

// The catalog provisioning builds for this project, Forms included, so the
// panel's view of a project is the real one.
const provisioned = await buildOrgResourcePresets({
  projectId,
  apiBaseUrl: "https://staging.example.org/api/public/v1",
  readToken: "osk_eventstoken",
});
const { events, forms, upcomingEvents, products, fundraisers } =
  await getOrganizeosPresetIds(projectId);
const formsResource = provisioned.resources.find(
  (resource) => resource.id === forms.resourceId
) as Resource;
const upcomingResource = provisioned.resources.find(
  (resource) => resource.id === upcomingEvents.resourceId
) as Resource;
const eventsResource = provisioned.resources.find(
  (resource) => resource.id === events.resourceId
) as Resource;

// The Forms catalog Resource as both writers write it.
const expectedFormsResource: Resource = {
  id: forms.resourceId,
  name: "OrganizeOS Forms",
  method: "get",
  url: `"https://staging.example.org/api/public/v1/forms"`,
  headers: [{ name: "Authorization", value: `"Bearer osk_eventstoken"` }],
};

// The Upcoming Events catalog Resource as both writers write it.
const expectedUpcomingResource: Resource = {
  id: upcomingEvents.resourceId,
  name: "Upcoming Events",
  method: "get",
  url: `"https://staging.example.org/api/public/v1/events?upcoming=true"`,
  headers: [{ name: "Authorization", value: `"Bearer osk_eventstoken"` }],
};

// An admin's own variables named "Forms", global and on the page.
const globalForms: DataSource = {
  type: "variable",
  id: "user-forms-global",
  scopeInstanceId: ROOT_INSTANCE_ID,
  name: "Forms",
  value: { type: "json", value: { data: [] } },
};
const pageForms: DataSource = {
  type: "variable",
  id: "user-forms-body",
  scopeInstanceId: "bodyId",
  name: "Forms",
  value: { type: "json", value: { data: [] } },
};

// A project as provisioning seeds it: the first Signup Form adds Forms.
const withoutForms = {
  resources: provisioned.resources.filter(
    (resource) => resource.id !== forms.resourceId
  ),
  dataSources: [] as DataSource[],
};
const withForms = { resources: provisioned.resources, dataSources: [] };
const withoutUpcoming = {
  resources: provisioned.resources.filter(
    (resource) => resource.id !== upcomingEvents.resourceId
  ),
  dataSources: [] as DataSource[],
};

const setProject = (
  {
    resources,
    dataSources,
  }: {
    resources: Resource[];
    dataSources: DataSource[];
  },
  {
    blocksEnabled = true,
    shopBlocksEnabled = true,
    siteFormsEnabled = false,
    givingBlocksEnabled = true,
    platformUrl = "https://app.example.org",
  }: {
    blocksEnabled?: boolean;
    shopBlocksEnabled?: boolean;
    siteFormsEnabled?: boolean;
    givingBlocksEnabled?: boolean;
    platformUrl?: string;
  } = {}
) => {
  const data = renderData(<$.Body ws:id="bodyId"></$.Body>);
  $instances.set(data.instances);
  $props.set(data.props);
  $breakpoints.set(new Map());
  $styles.set(new Map());
  $styleSources.set(new Map());
  $styleSourceSelections.set(new Map());
  $assets.set(new Map());
  $resources.set(new Map(resources.map((resource) => [resource.id, resource])));
  $dataSources.set(
    new Map(dataSources.map((dataSource) => [dataSource.id, dataSource]))
  );
  const pages = createDefaultPages({ rootInstanceId: "bodyId" });
  $pages.set(pages);
  $selectedPageId.set(pages.homePageId);
  $builderMode.set("design");
  $authPermit.set("build");
  selectInstance(["bodyId"]);
  $project.set({ id: projectId } as Project);
  serverSyncStore.transactionManager.currentStack = [];
  serverSyncStore.transactionManager.undoneStack = [];
  $organizeosSite.set({
    organizationId: "org-1",
    manageUrl: "https://app.example.org/dashboard",
    platformUrl,
    blocksEnabled,
    shopBlocksEnabled,
    siteFormsEnabled,
    givingBlocksEnabled,
  });
};

const getBlockRoots = () =>
  [...$instances.get().values()].filter(
    (instance) => instance.component === signupForm
  );

const getBlockDataProps = () =>
  getBlockRoots().map((root) =>
    [...$props.get().values()].find(
      (prop) => prop.instanceId === root.id && prop.name === "data"
    )
  );

// The resource bindings scoped to each block's root.
const getBlockBindings = () =>
  getBlockRoots().map((root) =>
    [...$dataSources.get().values()].filter(
      (dataSource) =>
        dataSource.type === "resource" && dataSource.scopeInstanceId === root.id
    )
  );

// Each block's `data` bound, by id, to the `.data` of the one binding its root
// brings, which references the Forms catalog Resource (or, for a copy, the copy
// of it Webstudio made).
const expectBoundToOwnBinding = ({ copies = 0 } = {}) => {
  const roots = getBlockRoots();
  const bindings = getBlockBindings();
  const props = getBlockDataProps();
  roots.forEach((root, index) => {
    expect(bindings[index]).toEqual([
      {
        type: "resource",
        id: expect.any(String),
        scopeInstanceId: root.id,
        name: "OrganizeOS Forms",
        resourceId: expect.any(String),
      },
    ]);
    const [binding] = bindings[index] as [
      Extract<DataSource, { type: "resource" }>,
    ];
    // the block's own binding, never a catalog one (a v5 id, which the
    // catalog's change guard keeps)
    expect(isOrganizeosCatalogResourceId(binding.id), binding.id).toBe(false);
    expect(props[index]).toEqual({
      id: expect.any(String),
      instanceId: root.id,
      name: "data",
      type: "expression",
      value: `${encodeDataSourceVariable(binding.id)}.data`,
    });
  });
  const resourceIds = bindings.map(
    ([binding]) => (binding as { resourceId: string }).resourceId
  );
  expect(
    resourceIds.filter((resourceId) => resourceId === forms.resourceId)
  ).toHaveLength(roots.length - copies);
  expect(isOrganizeosCatalogResourceId(forms.resourceId)).toBe(true);
  for (const resourceId of resourceIds) {
    expect($resources.get().get(resourceId)).toEqual({
      ...expectedFormsResource,
      id: resourceId,
    });
  }
  // never page-wide
  expect(
    [...$dataSources.get().values()].filter(
      (dataSource) =>
        dataSource.type === "resource" &&
        (dataSource.scopeInstanceId === ROOT_INSTANCE_ID ||
          dataSource.scopeInstanceId === "bodyId" ||
          dataSource.scopeInstanceId === undefined)
    )
  ).toEqual([]);
};

// Each block's `data` as the canvas renders it.
const getBlockDataValues = () => {
  const propValues = $propValuesByInstanceSelector.get();
  return getBlockRoots().map((root) =>
    propValues.get(getInstanceKey([root.id, "bodyId"]))?.get("data")
  );
};

// The value of each block's binding in its root's variable scope, which the
// Settings panel's expression editor and Variables section read.
const getBlockScopeFormsValues = () => {
  const variableValues = $variableValuesByInstanceSelector.get();
  const bindings = getBlockBindings();
  return getBlockRoots().map((root, index) =>
    variableValues
      .get(getInstanceKey([root.id, "bodyId", ROOT_INSTANCE_ID]))
      ?.get(bindings[index]?.[0]?.id ?? "")
  );
};

// GET /v1/forms's body, and the loader's result for it.
const formsBody = {
  data: [
    {
      id: "form-1",
      kind: "contact-signup",
      name: "Newsletter",
      fields: [
        {
          name: "email",
          label: "Email",
          type: "email",
          required: true,
          options: null,
        },
      ],
      opt_in: "single",
    },
  ],
};
const formsResult = { ok: true, status: 200, statusText: "", data: formsBody };

const cacheFormsResult = async () => {
  const request = await computeResourceRequest(
    expectedFormsResource,
    new Map()
  );
  $resourcesCache.set(new Map([[getResourceKey(request), formsResult]]));
};

const getStores = () => ({
  instances: $instances.get(),
  props: $props.get(),
  dataSources: $dataSources.get(),
  resources: $resources.get(),
  styles: $styles.get(),
  styleSources: $styleSources.get(),
  styleSourceSelections: $styleSourceSelections.get(),
  breakpoints: $breakpoints.get(),
});

const expectNothingWritten = (before: ReturnType<typeof getStores>) => {
  const after = getStores();
  for (const [name, store] of Object.entries(before)) {
    expect(after[name as keyof typeof after], name).toBe(store);
  }
};

// The number of undo steps so far: an insert adds exactly one.
const undoDepth = () => serverSyncStore.transactionManager.currentStack.length;

// The completion table entry of the test block: what an Event List's will be,
// with the collection and the empty box named by the ids the template gives.
const upcomingBlockData: BlockData = {
  catalog: "upcoming-events",
  bindingName: UPCOMING_EVENTS_BINDING_NAME,
  binds: [
    {
      instance: "events",
      prop: "data",
      value: (variable) =>
        `(${variable}.ok === true ? ${variable}.data.data : [])`,
    },
    {
      instance: "empty",
      prop: "data-ws-show",
      value: (variable) =>
        `${variable}.ok === true && ${variable}.data.data.length === 0`,
    },
  ],
};

// 0.309.0 computes prop and variable values asynchronously, and a resource's
// value only while its request plan is subscribed (the builder subscribes it
// in builder.tsx): every read of a value waits for it.
let unsubscribePlan: undefined | (() => void);

beforeEach(() => {
  organizeosBlockData.set(testBlock, upcomingBlockData);
  organizeosBlockData.delete(plainBlock);
  toastError.mockClear();
  toastInfo.mockClear();
  loaderFetch.mockReset();
  vi.mocked(executeStagedRuntimeMutation).mockClear();
  vi.mocked(insertWebstudioComponentAt).mockClear();
  vi.mocked(insertCompletedFragment).mockClear();
  $resourcesCache.set(new Map());
  unsubscribePlan = subscribeResourceRequestPlan(() => {});
});

afterEach(() => {
  unsubscribePlan?.();
  unsubscribePlan = undefined;
  vi.useRealTimers();
});

describe("insertOrganizeosBlock", () => {
  test("gives the block its own binding, scoped to its root, of the existing Forms Resource", async () => {
    setProject(withForms);
    const resources = $resources.get();

    expect(await insertOrganizeosBlock(signupForm)).toBe(true);

    expectBoundToOwnBinding();
    const [root] = getBlockRoots();
    expect($instances.get().get("bodyId")?.children).toEqual([
      { type: "id", value: root.id },
    ]);
    // the catalog Resource is used as it is: no Resource is written at all
    // (the catalog's change guard refuses a write that alters one)
    expect($resources.get()).toBe(resources);
    expect($resources.get()).toEqual(
      new Map(provisioned.resources.map((resource) => [resource.id, resource]))
    );
    expect(toastError).not.toHaveBeenCalled();
  });

  test("creates a missing Forms Resource with the deterministic id and the Events header, and never a second", async () => {
    setProject(withoutForms);

    expect(await insertOrganizeosBlock(signupForm)).toBe(true);

    // from the Events base with /forms and the Events Authorization header:
    // exactly what provisioning writes for this project, field for field
    expect($resources.get().get(forms.resourceId)).toStrictEqual(formsResource);
    expect($resources.get().get(forms.resourceId)).toEqual(
      expectedFormsResource
    );
    expect(expectedFormsResource.headers).toEqual(eventsResource.headers);
    expect(formsResource).toEqual(expectedFormsResource);
    expectBoundToOwnBinding();

    expect(await insertOrganizeosBlock(signupForm)).toBe(true);

    expect(getBlockRoots()).toHaveLength(2);
    expectBoundToOwnBinding();
    expect($resources.get().size).toBe(provisioned.resources.length);
  });

  test("adds the block, its binding and the Forms Resource in one undoable step", async () => {
    setProject(withoutForms);
    const before = getStores();
    const depth = undoDepth();

    expect(await insertOrganizeosBlock(signupForm)).toBe(true);
    expect(undoDepth()).toBe(depth + 1);
    emitCommand("undo");

    expect(getStores()).toEqual(before);
  });

  test("keeps a Forms Resource that appeared while the ids were derived", async () => {
    setProject(withoutForms);
    const inserting = insertOrganizeosBlock(signupForm);
    // e.g. a second click, or a re-provision synced in meanwhile
    const edited = { ...formsResource, name: "Forms (edited)" };
    $resources.set(new Map($resources.get()).set(edited.id, edited));

    expect(await inserting).toBe(true);
    expect($resources.get().get(forms.resourceId)).toBe(edited);
  });

  test("keeps a Forms Resource that appeared between the completion and the transaction", async () => {
    setProject(withoutForms);
    const edited = { ...formsResource, name: "Forms (edited)" };
    const ran = await beforeNextTransaction(() => {
      $resources.set(new Map($resources.get()).set(edited.id, edited));
    });

    expect(await insertOrganizeosBlock(signupForm)).toBe(true);

    expect(ran.value).toBe(true);
    expect($resources.get().get(forms.resourceId)).toBe(edited);
    expect(getBlockBindings()[0]).toEqual([
      expect.objectContaining({ resourceId: forms.resourceId }),
    ]);
  });

  test("leaves a Forms binding an older builder scoped at :root alone, and binds the block to its own", async () => {
    const rootBinding: DataSource = {
      type: "resource",
      id: forms.bindingId,
      scopeInstanceId: ROOT_INSTANCE_ID,
      name: "OrganizeOS Forms",
      resourceId: forms.resourceId,
    };
    setProject({ ...withForms, dataSources: [rootBinding] });

    expect(await insertOrganizeosBlock(signupForm)).toBe(true);

    expect($dataSources.get().get(forms.bindingId)).toBe(rootBinding);
    const [[binding]] = getBlockBindings();
    expect(binding.id).not.toBe(forms.bindingId);
    expect(getBlockDataProps()[0]?.value).toBe(
      `${encodeDataSourceVariable(binding.id)}.data`
    );
  });

  test("inserts at the drop target it is given", async () => {
    setProject(withForms);
    const data = renderData(
      <$.Body ws:id="bodyId">
        <$.Box ws:id="boxId"></$.Box>
      </$.Body>
    );
    $instances.set(data.instances);

    expect(
      await insertOrganizeosBlock(signupForm, {
        parentSelector: ["bodyId"],
        position: 0,
      })
    ).toBe(true);

    expectBoundToOwnBinding();
    const [root] = getBlockRoots();
    expect($instances.get().get("bodyId")?.children).toEqual([
      { type: "id", value: root.id },
      { type: "id", value: "boxId" },
    ]);
  });

  test("a block dropped on the canvas inserts through here, bound, where it is dropped", async () => {
    setProject(withForms);
    const data = renderData(
      <$.Body ws:id="bodyId">
        <$.Box ws:id="boxId"></$.Box>
      </$.Body>
    );
    $instances.set(data.instances);

    expect(
      commitCanvasDragDrop({
        dragPayload: {
          origin: "panel",
          type: "insert",
          dragComponent: signupForm,
        },
        dropTarget: {
          itemSelector: ["bodyId"],
          placement: {
            closestChildIndex: 0,
            indexAdjustment: 0,
            childrenOrientation: { type: "vertical", reverse: false },
          },
          indexWithinChildren: 0,
        },
      })
    ).toBe(true);

    await vi.waitFor(() => expect(getBlockRoots()).toHaveLength(1));
    expectBoundToOwnBinding();
    const [root] = getBlockRoots();
    expect($instances.get().get("bodyId")?.children).toEqual([
      { type: "id", value: root.id },
      { type: "id", value: "boxId" },
    ]);
    // never upstream's template insert, which would leave it unbound
    expect(insertWebstudioComponentAt).not.toHaveBeenCalled();
  });

  // 0.309.0's renderer lists a selection's tokens first (upstream #6408); the
  // blocks were drawn with their local styles first, so a site template's
  // block token restyles a block (ruling canvas OQ1)
  test("puts each instance's local styles ahead of its tokens", async () => {
    const eventList = "@organizeos/site-components:EventList";
    const styleSourceTypes = (values: string[]) =>
      values.map((id) => $styleSources.get().get(id)?.type);
    setProject(withForms);

    expect(await insertOrganizeosBlock(eventList)).toBe(true);

    const mixed = [...$styleSourceSelections.get().values()].filter(
      ({ values }) => {
        const types = styleSourceTypes(values);
        return types.includes("local") && types.includes("token");
      }
    );
    expect(mixed.length).toBeGreaterThan(0);
    for (const { values } of mixed) {
      const types = styleSourceTypes(values);
      expect(types).toEqual([
        ...types.filter((type) => type === "local"),
        ...types.filter((type) => type !== "local"),
      ]);
    }
  });

  test("refuses without build access, with the runtime's message once, writing nothing", async () => {
    setProject(withoutForms);
    // a page template, the one place the runtime layer refuses a commit
    const pages = $pages.get()!;
    $pages.set({
      ...pages,
      pageTemplates: new Map([
        [
          "template",
          {
            id: "template",
            name: "Template",
            title: "Template",
            rootInstanceId: "bodyId",
            meta: {},
          },
        ],
      ]),
    });
    $selectedPageId.set("template");
    $authPermit.set("view");
    const before = getStores();
    const depth = undoDepth();

    expect(await insertOrganizeosBlock(signupForm)).toBe(false);

    expectNothingWritten(before);
    expect(undoDepth()).toBe(depth);
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(toastError).toHaveBeenCalledWith(
      "Page templates can be edited only in design mode, with build access."
    );
  });

  describe("refuses, writing nothing", () => {
    const withEvents = (headers: Resource["headers"], url?: string) => ({
      ...withoutForms,
      resources: withoutForms.resources.map((resource) =>
        resource.id === events.resourceId
          ? { ...resource, headers, url: url ?? resource.url }
          : resource
      ),
    });

    test.each([
      [
        "the Events Resource is missing",
        {
          ...withoutForms,
          resources: withoutForms.resources.filter(
            (resource) => resource.id !== events.resourceId
          ),
        },
      ],
      [
        "the Events Resource is missing but Forms is there",
        {
          ...withForms,
          resources: withForms.resources.filter(
            (resource) => resource.id !== events.resourceId
          ),
        },
      ],
      ["the Events Resource has no headers", withEvents([])],
      [
        "the Events Resource has a blank Authorization header",
        withEvents([{ name: "Authorization", value: `""` }]),
      ],
      [
        "the Events Resource has another header only",
        withEvents([{ name: "Cache-Control", value: `"max-age=60"` }]),
      ],
      [
        "Forms must be created and the Events URL is not the provisioned one",
        withEvents(eventsResource.headers, `"https://example.org/" + path`),
      ],
    ])("when %s", async (_case, project) => {
      setProject(project);
      const before = getStores();

      expect(await insertOrganizeosBlock(signupForm)).toBe(false);

      expectNothingWritten(before);
      expect(toastError).toHaveBeenCalledTimes(1);
      expect(toastError).toHaveBeenCalledWith(refusal);
    });

    test("when there is no project", async () => {
      setProject(withForms);
      $project.set(undefined);
      const before = getStores();

      expect(await insertOrganizeosBlock(signupForm)).toBe(false);

      expectNothingWritten(before);
    });

    test.each([
      ["clicked", undefined],
      ["dropped", { parentSelector: ["bodyId"], position: 0 }],
    ] as const)(
      "when the org is denied the blocks, %s",
      async (_case, insertable) => {
        setProject(withForms, { blocksEnabled: false });
        const before = getStores();

        expect(
          await insertOrganizeosBlock(
            signupForm,
            insertable === undefined
              ? undefined
              : {
                  ...insertable,
                  parentSelector: [...insertable.parentSelector],
                }
          )
        ).toBe(false);

        expectNothingWritten(before);
        expect(toastError).toHaveBeenCalledWith(notOnAllowlist);
      }
    );

    test("when the project is not an org's", async () => {
      setProject(withForms);
      $organizeosSite.set(undefined);
      const before = getStores();

      expect(await insertOrganizeosBlock(signupForm)).toBe(false);

      expectNothingWritten(before);
      expect(toastError).toHaveBeenCalledWith(notOnAllowlist);
    });
  });

  test.each([
    ["exists", withForms],
    ["is created", withoutForms],
  ])(
    "binds the block's own binding, not a user variable named Forms, when the Forms Resource %s",
    async (_case, project) => {
      setProject({
        resources: project.resources,
        dataSources: [globalForms, pageForms],
      });

      expect(await insertOrganizeosBlock(signupForm)).toBe(true);

      expectBoundToOwnBinding();
      expect($dataSources.get().get(globalForms.id)).toBe(globalForms);
      expect($dataSources.get().get(pageForms.id)).toBe(pageForms);
    }
  );
});

describe("the inline Signup Form", () => {
  const inline = "@organizeos/site-components:SignupFormInline";

  test("shares the Signup Form's table entry", () => {
    expect(organizeosBlockData.get(inline)).toBe(
      organizeosBlockData.get(signupForm)
    );
  });

  test("with the Forms Resource present, brings its own binding and writes no Resource", async () => {
    setProject(withForms);
    const resources = $resources.get();

    expect(await insertOrganizeosBlock(inline)).toBe(true);

    expectBoundToOwnBinding();
    expect($resources.get()).toBe(resources);
    const [root] = getBlockRoots();
    // the inline tree: one Email Field and the Submit Button in one row
    expect(
      [...$instances.get().values()].filter(
        (instance) => instance.component === "@organizeos/site-components:Field"
      )
    ).toHaveLength(1);
    expect($selectedInstanceSelector.get()?.[0]).toBe(root.id);
    expect(toastError).not.toHaveBeenCalled();
  });

  test("with the Forms Resource missing, writes it in provisioning's shape", async () => {
    setProject(withoutForms);

    expect(await insertOrganizeosBlock(inline)).toBe(true);

    expect($resources.get().get(forms.resourceId)).toStrictEqual(formsResource);
    expectBoundToOwnBinding();
  });

  test("a stacked and an inline form each bring a binding of their own", async () => {
    setProject(withForms);

    expect(await insertOrganizeosBlock(signupForm)).toBe(true);
    selectInstance(["bodyId"]);
    expect(await insertOrganizeosBlock(inline)).toBe(true);

    expect(getBlockRoots()).toHaveLength(2);
    expectBoundToOwnBinding();
  });
});

describe("the inserted block's data", () => {
  test("the builder's loader requests Forms for the page with the block, and the block renders its body", async () => {
    setProject(withoutForms);
    expect(await insertOrganizeosBlock(signupForm)).toBe(true);
    loaderFetch.mockImplementation(async (_url: string, init: RequestInit) => {
      const requests = JSON.parse(String(init.body)) as ResourceRequest[];
      return {
        ok: true,
        json: async () =>
          requests.map((request) => [getResourceKey(request), formsResult]),
      };
    });

    vi.useFakeTimers();
    const unsubscribe = subscribeResources();
    await vi.advanceTimersByTimeAsync(1000);

    // Forms alone: nothing else in the catalog is used on the page
    expect(loaderFetch).toHaveBeenCalledTimes(1);
    const [url, init] = loaderFetch.mock.calls[0];
    expect(url).toBe("/rest/resources-loader");
    expect(JSON.parse(init.body)).toEqual([
      {
        name: "OrganizeOS Forms",
        method: "get",
        url: "https://staging.example.org/api/public/v1/forms",
        searchParams: [],
        headers: [{ name: "Authorization", value: "Bearer osk_eventstoken" }],
      },
    ]);
    // read before the plan is unsubscribed, which empties it
    await vi.waitFor(() => {
      expect(getBlockDataValues()).toEqual([formsBody]);
      expect(getBlockScopeFormsValues()).toEqual([formsResult]);
    });
    unsubscribe();
  });

  test("the builder loads nothing on a page without a block", async () => {
    setProject(withoutForms);
    expect(await insertOrganizeosBlock(signupForm)).toBe(true);
    const pages = $pages.get()!;
    const other = {
      ...pages.pages.get(pages.homePageId)!,
      id: "other",
      path: "/other",
      rootInstanceId: "otherBody",
    };
    $instances.set(
      new Map($instances.get()).set("otherBody", {
        type: "instance",
        id: "otherBody",
        component: "Body",
        children: [],
      })
    );
    $pages.set({ ...pages, pages: new Map(pages.pages).set("other", other) });
    $selectedPageId.set("other");

    vi.useFakeTimers();
    const unsubscribe = subscribeResources();
    await vi.advanceTimersByTimeAsync(1000);
    unsubscribe();

    expect(loaderFetch).not.toHaveBeenCalled();
  });

  test("keeps the binding's value with a :root variable named Forms listed after it", async () => {
    setProject(withoutForms);
    expect(await insertOrganizeosBlock(signupForm)).toBe(true);
    $dataSources.set(
      new Map($dataSources.get()).set(globalForms.id, globalForms)
    );
    expect([...$dataSources.get().keys()].slice(-1)).toEqual([globalForms.id]);
    await cacheFormsResult();

    await vi.waitFor(() => {
      expect(getBlockDataValues()).toEqual([formsBody]);
      expect(getBlockScopeFormsValues()).toEqual([formsResult]);
    });
  });
});

describe("a copy of an inserted block, with a page variable named Forms", () => {
  const insertNextToPageForms = async () => {
    setProject({ ...withForms, dataSources: [pageForms] });
    expect(await insertOrganizeosBlock(signupForm)).toBe(true);
    await cacheFormsResult();
  };

  test("keeps its own binding when it is duplicated, and reads the same forms", async () => {
    await insertNextToPageForms();

    emitCommand("duplicateInstance");

    // Webstudio copies the binding with the block, and gives the copy its
    // own copy of the Resource
    expect(getBlockRoots()).toHaveLength(2);
    expectBoundToOwnBinding({ copies: 1 });
    await vi.waitFor(() =>
      expect(getBlockDataValues()).toEqual([formsBody, formsBody])
    );
  });

  test("keeps its own binding when it is copied and pasted", async () => {
    await insertNextToPageForms();

    const clipboardData = (await instanceText.onCopy?.()) ?? "";
    expect(await instanceText.onPaste?.(clipboardData)).toEqual({
      success: true,
      data: { handled: true },
    });

    expect(getBlockRoots()).toHaveLength(2);
    expectBoundToOwnBinding({ copies: 1 });
    await vi.waitFor(() =>
      expect(getBlockDataValues()).toEqual([formsBody, formsBody])
    );
  });
});

describe("deleting what uses the catalog", () => {
  test("a deleted block takes its binding, and leaves the Forms Resource", async () => {
    setProject(withoutForms);
    expect(await insertOrganizeosBlock(signupForm)).toBe(true);
    expect(await insertOrganizeosBlock(signupForm)).toBe(true);
    const [first, second] = getBlockRoots();
    const [[firstBinding]] = getBlockBindings();

    executeRuntimeMutation({
      id: "instances.deleteBySelector",
      input: { instanceSelector: [first.id, "bodyId"] },
    });

    expect($dataSources.get().has(firstBinding.id)).toBe(false);
    expect($resources.get().get(forms.resourceId)).toEqual(
      expectedFormsResource
    );
    // so the other block still reads it
    await cacheFormsResult();
    expect(getBlockRoots()).toEqual([second]);
    await vi.waitFor(() => expect(getBlockDataValues()).toEqual([formsBody]));
  });

  test("a deleted copy takes its own copy of the Resource", async () => {
    setProject(withForms);
    expect(await insertOrganizeosBlock(signupForm)).toBe(true);
    emitCommand("duplicateInstance");
    const [, copy] = getBlockRoots();
    const [, [copyBinding]] = getBlockBindings();
    const copiedResourceId = (copyBinding as { resourceId: string }).resourceId;
    expect(copiedResourceId).not.toBe(forms.resourceId);

    executeRuntimeMutation({
      id: "instances.deleteBySelector",
      input: { instanceSelector: [copy.id, "bodyId"] },
    });

    expect($resources.get().has(copiedResourceId)).toBe(false);
    expect($resources.get().has(forms.resourceId)).toBe(true);
  });

  test("a binding deleted in the data panel leaves the catalog Resource", async () => {
    setProject(withForms);
    expect(await insertOrganizeosBlock(signupForm)).toBe(true);
    const [[binding]] = getBlockBindings();

    executeRuntimeMutation({
      id: "variables.delete",
      input: { dataSourceId: binding.id },
    });

    expect($dataSources.get().has(binding.id)).toBe(false);
    expect($resources.get().get(forms.resourceId)).toBe(formsResource);
  });
});

// The test block's instances, in the order they were inserted.
const getTestBlocks = () => {
  const instances = $instances.get();
  return [...instances.values()]
    .filter((instance) => instance.label === "Test Event Block")
    .map((root) => {
      const children = root.children.flatMap((child) =>
        child.type === "id" ? [instances.get(child.value) as Instance] : []
      );
      return {
        root,
        collection: children.find(
          (child) => child.component === "ws:collection"
        ) as Instance,
        empty: children.find((child) => child.label === "Empty") as Instance,
      };
    });
};

const getInstanceProps = (instanceId: Instance["id"], name: string) =>
  [...$props.get().values()].filter(
    (prop) => prop.instanceId === instanceId && prop.name === name
  );

const getResourceBindings = () =>
  [...$dataSources.get().values()].filter(
    (dataSource): dataSource is Extract<DataSource, { type: "resource" }> =>
      dataSource.type === "resource"
  );

describe("an Events block, through the completion table", () => {
  const upcomingResult = (data: unknown, status = 200) => ({
    ok: status >= 200 && status < 300,
    status,
    statusText: "",
    data,
  });
  const cacheUpcomingResult = async (result: unknown) => {
    const request = await computeResourceRequest(
      expectedUpcomingResource,
      new Map()
    );
    $resourcesCache.set(new Map([[getResourceKey(request), result]]));
  };

  test("creates a missing Upcoming Events Resource with the deterministic id, the Events header and <base>/events?upcoming=true, and never a second", async () => {
    setProject(withoutUpcoming);

    expect(await insertOrganizeosBlock(testBlock)).toBe(true);

    // exactly what provisioning writes for this project, field for field
    expect($resources.get().get(upcomingEvents.resourceId)).toStrictEqual(
      upcomingResource
    );
    expect($resources.get().get(upcomingEvents.resourceId)).toEqual(
      expectedUpcomingResource
    );
    expect(expectedUpcomingResource.headers).toEqual(eventsResource.headers);
    expect(upcomingResource).toEqual(expectedUpcomingResource);
    expect(getResourceBindings().map((binding) => binding.resourceId)).toEqual([
      upcomingEvents.resourceId,
    ]);

    expect(await insertOrganizeosBlock(testBlock)).toBe(true);

    expect(getTestBlocks()).toHaveLength(2);
    expect(getResourceBindings().map((binding) => binding.resourceId)).toEqual([
      upcomingEvents.resourceId,
      upcomingEvents.resourceId,
    ]);
    expect($resources.get().size).toBe(provisioned.resources.length);
    // no Forms, nor anything else the block does not use
    expect($resources.get().get(forms.resourceId)).toEqual(formsResource);
  });

  test("uses an Upcoming Events Resource the project has as it is", async () => {
    setProject(withForms);
    const resources = $resources.get();

    expect(await insertOrganizeosBlock(testBlock)).toBe(true);

    // no Resource is written at all
    expect($resources.get()).toBe(resources);
    expect($resources.get()).toEqual(
      new Map(provisioned.resources.map((resource) => [resource.id, resource]))
    );
    expect(getResourceBindings()).toEqual([
      expect.objectContaining({ resourceId: upcomingEvents.resourceId }),
    ]);
  });

  test("keeps an Upcoming Events Resource that appeared between the completion and the transaction", async () => {
    setProject(withoutUpcoming);
    const edited = { ...upcomingResource, name: "Upcoming (edited)" };
    const ran = await beforeNextTransaction(() => {
      $resources.set(new Map($resources.get()).set(edited.id, edited));
    });

    expect(await insertOrganizeosBlock(testBlock)).toBe(true);

    expect(ran.value).toBe(true);
    expect($resources.get().get(upcomingEvents.resourceId)).toBe(edited);
  });

  test("binds the collection's data and the empty box's show to its own binding, scoped to the block's root, by id", async () => {
    setProject(withoutUpcoming);

    expect(await insertOrganizeosBlock(testBlock)).toBe(true);

    const [{ root, collection, empty }] = getTestBlocks();
    expect($instances.get().get("bodyId")?.children).toEqual([
      { type: "id", value: root.id },
    ]);
    const bindings = getResourceBindings();
    expect(bindings).toEqual([
      {
        type: "resource",
        id: expect.any(String),
        scopeInstanceId: root.id,
        name: "OrganizeOS Upcoming Events",
        resourceId: upcomingEvents.resourceId,
      },
    ]);
    const variable = encodeDataSourceVariable(bindings[0].id);
    expect(getInstanceProps(collection.id, "data")).toEqual([
      {
        id: expect.any(String),
        instanceId: collection.id,
        name: "data",
        type: "expression",
        value: `(${variable}.ok === true ? ${variable}.data.data : [])`,
      },
    ]);
    expect(getInstanceProps(empty.id, "data-ws-show")).toEqual([
      {
        id: expect.any(String),
        instanceId: empty.id,
        name: "data-ws-show",
        type: "expression",
        value: `${variable}.ok === true && ${variable}.data.data.length === 0`,
      },
    ]);
    // what the template made under the same names is replaced, and the rest
    // of the collection's props stay
    expect(getInstanceProps(collection.id, "item")).toEqual([
      expect.objectContaining({ type: "parameter" }),
    ]);
    // never page-wide
    expect(
      getResourceBindings().filter(
        (binding) =>
          binding.scopeInstanceId === ROOT_INSTANCE_ID ||
          binding.scopeInstanceId === "bodyId" ||
          binding.scopeInstanceId === undefined
      )
    ).toEqual([]);
  });

  test("gives each block its own binding", async () => {
    setProject(withForms);

    expect(await insertOrganizeosBlock(testBlock)).toBe(true);
    expect(await insertOrganizeosBlock(testBlock)).toBe(true);

    const blocks = getTestBlocks();
    const bindings = getResourceBindings();
    expect(bindings).toHaveLength(2);
    expect(bindings[0].id).not.toBe(bindings[1].id);
    blocks.forEach(({ root, collection }) => {
      const binding = bindings.find(
        (item) => item.scopeInstanceId === root.id
      ) as DataSource;
      expect(getInstanceProps(collection.id, "data")[0]?.value).toBe(
        `(${encodeDataSourceVariable(binding.id)}.ok === true ? ${encodeDataSourceVariable(binding.id)}.data.data : [])`
      );
    });
  });

  test("the collection and the boxes read the cached result", async () => {
    setProject(withForms);
    expect(await insertOrganizeosBlock(testBlock)).toBe(true);
    const [{ root, collection, empty }] = getTestBlocks();
    const read = (instance: Instance, name: string) =>
      $propValuesByInstanceSelector
        .get()
        .get(getInstanceKey([instance.id, root.id, "bodyId"]))
        ?.get(name);
    const body = { data: [{ title: "a" }, { title: "b" }] };

    await cacheUpcomingResult(upcomingResult(body));
    await vi.waitFor(() => {
      expect(read(collection, "data")).toEqual(body.data);
      expect(read(empty, "data-ws-show")).toBe(false);
    });

    await cacheUpcomingResult(upcomingResult({ data: [] }));
    await vi.waitFor(() => {
      expect(read(collection, "data")).toEqual([]);
      expect(read(empty, "data-ws-show")).toBe(true);
    });

    // a failed read hands over an error body, never a list
    await cacheUpcomingResult(upcomingResult({ error: "unavailable" }, 503));
    await vi.waitFor(() => {
      expect(read(collection, "data")).toEqual([]);
      expect(read(empty, "data-ws-show")).toBe(false);
    });
  });

  test("one undo removes the block, its binding and an Upcoming Events Resource it created", async () => {
    setProject(withoutUpcoming);
    const before = getStores();
    const depth = undoDepth();

    expect(await insertOrganizeosBlock(testBlock)).toBe(true);
    expect($resources.get().has(upcomingEvents.resourceId)).toBe(true);
    expect(undoDepth()).toBe(depth + 1);
    emitCommand("undo");

    expect(getStores()).toEqual(before);
  });

  test("inserts a template key with no entry untouched", async () => {
    // Events is missing: a block that reads no data does not need it
    setProject({
      ...withForms,
      resources: withForms.resources.filter(
        (resource) => resource.id !== events.resourceId
      ),
    });
    const resources = $resources.get();
    const dataSources = $dataSources.get();

    expect(await insertOrganizeosBlock(plainBlock)).toBe(true);

    const section = [...$instances.get().values()].filter(
      (instance) => instance.label === "Test Plain Block"
    );
    expect(section).toHaveLength(1);
    expect($instances.get().get("bodyId")?.children).toEqual([
      { type: "id", value: section[0].id },
    ]);
    expect($resources.get()).toBe(resources);
    expect($dataSources.get()).toBe(dataSources);
    expect([...$props.get().values()]).toEqual([]);
    expect(toastError).not.toHaveBeenCalled();
  });

  test("an events entry binds Events as it is, and creates nothing", async () => {
    organizeosBlockData.set(testBlock, {
      catalog: "events",
      bindingName: EVENTS_BINDING_NAME,
      binds: [
        { instance: "events", prop: "data", value: (variable) => variable },
      ],
    });
    // neither Forms nor Upcoming Events
    const project = {
      resources: provisioned.resources.filter(
        (resource) =>
          resource.id !== forms.resourceId &&
          resource.id !== upcomingEvents.resourceId
      ),
      dataSources: [] as DataSource[],
    };
    setProject(project);

    expect(await insertOrganizeosBlock(testBlock)).toBe(true);

    expect($resources.get().size).toBe(project.resources.length);
    expect(getResourceBindings()).toEqual([
      {
        type: "resource",
        id: expect.any(String),
        scopeInstanceId: getTestBlocks()[0].root.id,
        name: "OrganizeOS Events",
        resourceId: events.resourceId,
      },
    ]);
    const [{ collection }] = getTestBlocks();
    expect(getInstanceProps(collection.id, "data")[0]?.value).toBe(
      encodeDataSourceVariable(getResourceBindings()[0].id)
    );
  });

  test("an events entry with a Resource of its own creates that Resource, a copy of the Events request", () => {
    organizeosBlockData.set(testBlock, {
      catalog: "events",
      ownResource: { name: "Own Events" },
      bindingName: EVENTS_BINDING_NAME,
      binds: [
        { instance: "events", prop: "data", value: (variable) => variable },
      ],
    });

    const completion = completeOrganizeosFragment({
      component: testBlock,
      fragment: getComponentTemplateData(testBlock),
      presetIds: { events, forms, upcomingEvents, products, fundraisers },
      resources: new Map(provisioned.resources.map((item) => [item.id, item])),
    });

    const binding =
      completion.status === "ready" ? completion.binding : undefined;
    expect(binding?.resourceId).not.toBe(events.resourceId);
    expect(binding?.resource).toEqual({
      id: binding?.resourceId,
      name: "Own Events",
      method: "get",
      url: eventsResource.url,
      headers: [
        { name: "Authorization", value: eventsResource.headers[0].value },
      ],
    });
  });

  // The insert returns only its roots' ids, and the rest are found by walking
  // the inserted tree against the template: here a walk that misses one.
  test.each([
    ["the block's root", (id: string) => id === "root"],
    ["a bound instance", (id: string) => id === "events"],
  ])(
    "refuses, writing nothing, when the insert's ids miss %s",
    async (_case, isMissed) => {
      setProject(withForms);
      const before = getStores();
      const depth = undoDepth();
      const actual =
        await vi.importActual<typeof import("./staged-data")>("./staged-data");
      vi.mocked(insertCompletedFragment).mockImplementationOnce((args) =>
        actual.insertCompletedFragment({
          ...args,
          complete: (data, ids, rootId) => {
            const rootTemplateId = args.fragment.children[0]?.value;
            args.complete(
              data,
              new Map(
                [...ids].filter(
                  ([templateId]) =>
                    isMissed(
                      templateId === rootTemplateId ? "root" : templateId
                    ) === false
                )
              ),
              rootId
            );
          },
        })
      );

      expect(await insertOrganizeosBlock(testBlock)).toBe(false);

      expectNothingWritten(before);
      expect(undoDepth()).toBe(depth);
      expect(toastError).toHaveBeenCalledTimes(1);
      expect(toastError).toHaveBeenCalledWith("Cannot add Test Event Block.");
    }
  );

  test("refuses anything but an OrganizeOS block, writing nothing", async () => {
    setProject(withForms);
    const before = getStores();

    expect(await insertOrganizeosBlock("Box")).toBe(false);

    expectNothingWritten(before);
    expect(insertCompletedFragment).not.toHaveBeenCalled();
  });

  describe("refuses, writing nothing", () => {
    const testRefusal =
      "Cannot add Test Event Block: this site's link to your organization's data was removed or changed. Contact OrganizeOS support to restore it.";
    const withEvents = (
      project: typeof withoutUpcoming,
      headers: Resource["headers"],
      url?: string
    ) => ({
      ...project,
      resources: project.resources.map((resource) =>
        resource.id === events.resourceId
          ? { ...resource, headers, url: url ?? resource.url }
          : resource
      ),
    });

    test.each([
      [
        "Events is missing",
        {
          ...withoutUpcoming,
          resources: withoutUpcoming.resources.filter(
            (resource) => resource.id !== events.resourceId
          ),
        },
      ],
      [
        "Events is missing but Upcoming Events is there",
        {
          ...withForms,
          resources: withForms.resources.filter(
            (resource) => resource.id !== events.resourceId
          ),
        },
      ],
      ["Events has no headers", withEvents(withoutUpcoming, [])],
      [
        "Events has a blank Authorization header",
        withEvents(withoutUpcoming, [{ name: "Authorization", value: `""` }]),
      ],
      [
        "Events has another header only",
        withEvents(withoutUpcoming, [
          { name: "Cache-Control", value: `"max-age=60"` },
        ]),
      ],
      [
        "Upcoming Events must be created and the Events URL is not the provisioned one",
        withEvents(
          withoutUpcoming,
          eventsResource.headers,
          `"https://example.org/" + path`
        ),
      ],
    ])("when %s", async (_case, project) => {
      setProject(project);
      const before = getStores();

      expect(await insertOrganizeosBlock(testBlock)).toBe(false);

      expectNothingWritten(before);
      expect(toastError).toHaveBeenCalledTimes(1);
      expect(toastError).toHaveBeenCalledWith(testRefusal);
    });

    test("for an events entry too, when Events has no Authorization", async () => {
      organizeosBlockData.set(testBlock, {
        catalog: "events",
        bindingName: EVENTS_BINDING_NAME,
        binds: [
          { instance: "events", prop: "data", value: (variable) => variable },
        ],
      });
      setProject(withEvents(withForms, []));
      const before = getStores();

      expect(await insertOrganizeosBlock(testBlock)).toBe(false);

      expectNothingWritten(before);
      expect(toastError).toHaveBeenCalledWith(testRefusal);
    });

    test("when a bind names an instance the template does not have", async () => {
      organizeosBlockData.set(testBlock, {
        ...upcomingBlockData,
        binds: [
          ...upcomingBlockData.binds,
          { instance: "not-in-the-template", prop: "data", value: () => "1" },
        ],
      });
      setProject(withForms);
      const before = getStores();

      expect(await insertOrganizeosBlock(testBlock)).toBe(false);

      expectNothingWritten(before);
      expect(toastError).toHaveBeenCalledTimes(1);
    });

    test("not when the Events URL is not the literal but Upcoming Events exists", async () => {
      setProject(
        withEvents(
          withForms,
          eventsResource.headers,
          `"https://example.org/" + path`
        )
      );

      expect(await insertOrganizeosBlock(testBlock)).toBe(true);
      expect(toastError).not.toHaveBeenCalled();
    });
  });
});

describe("shared tokens", () => {
  const getTokens = (name: string) =>
    [...$styleSources.get().values()].filter(
      (source) => source.type === "token" && source.name.startsWith(name)
    );

  test("a second Signup Form after OS Input was restyled uses the restyled token, and adds no OS Input-1", async () => {
    setProject(withForms);
    expect(await insertOrganizeosBlock(signupForm)).toBe(true);
    const [input] = getTokens("OS Input");
    expect(getTokens("OS Input")).toHaveLength(1);

    // the designer restyles the token
    const restyled = { type: "rgb", r: 255, g: 0, b: 0, alpha: 1 } as const;
    const styles = new Map($styles.get());
    for (const [key, style] of styles) {
      if (
        style.styleSourceId === input.id &&
        style.property === "backgroundColor"
      ) {
        styles.set(key, { ...style, value: restyled });
      }
    }
    $styles.set(styles);

    expect(await insertOrganizeosBlock(signupForm)).toBe(true);

    expect(getBlockRoots()).toHaveLength(2);
    // one token of each name, the designer's
    expect(getTokens("OS Input")).toEqual([input]);
    expect(getTokens("OS Input-1")).toEqual([]);
    for (const name of [
      "OS Form Heading",
      "OS Field",
      "OS Button",
      "OS Message",
    ]) {
      expect(getTokens(name)).toHaveLength(1);
    }
    expect(
      [...$styles.get().values()].filter(
        (style) =>
          style.styleSourceId === input.id &&
          style.property === "backgroundColor"
      )
    ).toEqual([expect.objectContaining({ value: restyled })]);
    // and both blocks' inputs wear it
    const inputs = [...$instances.get().values()].filter(
      (instance) =>
        instance.component === "@organizeos/site-components:FieldInput"
    );
    expect(inputs).toHaveLength(4);
    for (const instance of inputs) {
      expect($styleSourceSelections.get().get(instance.id)?.values).toContain(
        input.id
      );
    }
  });
});

describe("the inserted Event List's and Event Card's data", () => {
  const eventList = "@organizeos/site-components:EventList";
  const eventCard = "@organizeos/site-components:EventCard";
  const cachedResult = (data: unknown, status = 200) => ({
    ok: status >= 200 && status < 300,
    status,
    statusText: "",
    data,
  });
  const cacheUpcoming = async (result?: unknown) => {
    const request = await computeResourceRequest(
      expectedUpcomingResource,
      new Map()
    );
    $resourcesCache.set(
      new Map(result === undefined ? [] : [[getResourceKey(request), result]])
    );
  };

  // The block's instances and what the canvas computes for them, by the
  // selector of the first card's: block root > collection > item 0 > card.
  const readBlock = (block: Instance["id"]) => {
    const instances = $instances.get();
    const byLabel = (label: string) =>
      [...instances.values()].filter((instance) => instance.label === label);
    const root = instances.get(block) as Instance;
    const [collection] = byLabel("Events");
    const [empty] = byLabel("No upcoming events");
    const [unavailable] = byLabel("Events unavailable");
    const [card] = [...instances.values()].filter(
      (instance) => instance.tag === "article"
    );
    const [starts] = byLabel("Starts");
    const [link] = byLabel("Event link");
    const [title] = byLabel("Title");
    const propValues = $propValuesByInstanceSelector.get();
    const read = (selector: string[], name: string) =>
      propValues.get(getInstanceKey(selector))?.get(name);
    const outer = [root.id, "bodyId"];
    const item = (index: number) => [
      `${collection.id}[${index}]`,
      collection.id,
      ...outer,
    ];
    return {
      root,
      collection,
      items: [...propValues.keys()].filter((key) =>
        key.includes(`${collection.id}[`)
      ),
      collectionData: read([collection.id, ...outer], "data"),
      emptyShown: read([empty.id, ...outer], "data-ws-show"),
      unavailableShown: read([unavailable.id, ...outer], "data-ws-show"),
      timeZone: (index: number) =>
        read([starts.id, card.id, ...item(index)], "timeZone"),
      datetime: (index: number) =>
        read([starts.id, card.id, ...item(index)], "datetime"),
      href: (index: number) => read([link.id, card.id, ...item(index)], "href"),
      reloadDocument: (index: number) =>
        read([link.id, card.id, ...item(index)], "reloadDocument"),
      titleExpression: title.children,
    };
  };
  // The root and the card share the label "Event Card"; the root is the Share
  // Code Carrier, and the card is the article.
  const getRoot = (label: string) =>
    [...$instances.get().values()].filter(
      (instance) =>
        instance.label === label &&
        instance.component === "@organizeos/site-components:ShareCodeCarrier"
    )[0] as Instance;

  test("an Event List brings an Upcoming Events binding scoped to its root, never page-wide", async () => {
    setProject(withoutUpcoming);

    expect(await insertOrganizeosBlock(eventList)).toBe(true);

    const root = getRoot("Event List");
    expect($instances.get().get("bodyId")?.children).toEqual([
      { type: "id", value: root.id },
    ]);
    expect(getResourceBindings()).toEqual([
      {
        type: "resource",
        id: expect.any(String),
        scopeInstanceId: root.id,
        name: "OrganizeOS Upcoming Events",
        resourceId: upcomingEvents.resourceId,
      },
    ]);
    expect($resources.get().get(upcomingEvents.resourceId)).toEqual(
      expectedUpcomingResource
    );
    // the card's parameter is the collection's, and nothing else is a binding
    expect(
      [...$dataSources.get().values()].map((dataSource) => dataSource.type)
    ).toEqual(["parameter", "resource"]);
  });

  // The published page iterates `Object.entries(<bind> ?? {})`, and `??` binds
  // tighter than `?:`: the condition has to be parenthesized, or `?? {}` guards
  // only the `[]` branch and a 200 without a list throws during render.
  test.each([
    [
      "an Event List",
      eventList,
      "Event List",
      (variable: string) => `${variable}.data.data`,
    ],
    [
      "an Event Card",
      eventCard,
      "Event Card",
      (variable: string) => `${variable}.data.data.slice(0, 1)`,
    ],
  ])(
    "binds %s's collection to a parenthesized condition",
    async (_case, name, label, list) => {
      setProject(withoutUpcoming);
      expect(await insertOrganizeosBlock(name)).toBe(true);

      const [binding] = getResourceBindings();
      const variable = encodeDataSourceVariable(binding.id);
      const [collection] = [...$instances.get().values()].filter(
        (instance) => instance.label === "Events"
      );
      expect(getRoot(label)).toBeDefined();
      expect(getInstanceProps(collection.id, "data")).toEqual([
        expect.objectContaining({
          value: `(${variable}.ok === true ? ${list(variable)} : [])`,
        }),
      ]);
    }
  );

  test("renders the fixture's events in order, each start time in the event's own zone, with the link to its page", async () => {
    setProject(withForms);
    expect(await insertOrganizeosBlock(eventList)).toBe(true);
    await cacheUpcoming(cachedResult(eventsBody));

    await vi.waitFor(() => {
      const block = readBlock(getRoot("Event List").id);

      expect(block.collectionData).toEqual(eventsBody.data);
      expect(block.items.length).toBeGreaterThan(0);
      eventsBody.data.forEach((event, index) => {
        expect(block.timeZone(index)).toBe(event.timezone);
        expect(block.datetime(index)).toBe(event.start_time);
        // the platform's event page on the site's own host, as a document
        // navigation (the site has no route there)
        expect(block.href(index)).toBe(`/events/${event.slug}`);
        expect(block.reloadDocument(index)).toBe(true);
      });
      expect(block.timeZone(0)).toBe("America/Chicago");
      expect(block.timeZone(2)).toBe("America/Los_Angeles");
      // neither the empty box nor the Unavailable box
      expect(block.emptyShown).toBe(false);
      expect(block.unavailableShown).toBe(false);
    });
  });

  test("shows the empty box, and no item, for an empty list", async () => {
    setProject(withForms);
    expect(await insertOrganizeosBlock(eventList)).toBe(true);
    await cacheUpcoming(cachedResult({ data: [] }));

    await vi.waitFor(() => {
      const block = readBlock(getRoot("Event List").id);

      expect(block.collectionData).toEqual([]);
      expect(block.items).toEqual([]);
      expect(block.emptyShown).toBe(true);
      expect(block.unavailableShown).toBe(false);
    });
  });

  test.each([
    ["a 503", cachedResult({ error: "unavailable" }, 503)],
    [
      "a 429, with its retryAfter",
      cachedResult({ error: "rate_limited", retryAfter: 30 }, 429),
    ],
    ["a 401", cachedResult({ error: "unauthorized" }, 401)],
  ])(
    "shows the Unavailable box, and no item, after %s",
    async (_case, result) => {
      setProject(withForms);
      expect(await insertOrganizeosBlock(eventList)).toBe(true);
      await cacheUpcoming(result);

      await vi.waitFor(() => {
        const block = readBlock(getRoot("Event List").id);

        expect(block.collectionData).toEqual([]);
        expect(block.items).toEqual([]);
        expect(block.emptyShown).toBe(false);
        expect(block.unavailableShown).toBe(true);
      });
    }
  );

  test("shows nothing while the Resource has not loaded", async () => {
    setProject(withForms);
    expect(await insertOrganizeosBlock(eventList)).toBe(true);
    await cacheUpcoming();

    await vi.waitFor(() => {
      const block = readBlock(getRoot("Event List").id);

      expect(block.collectionData).toEqual([]);
      expect(block.items).toEqual([]);
      expect(block.emptyShown).toBe(false);
      expect(block.unavailableShown).toBe(false);
    });
  });

  test("an Event Card renders the first event only, and the same boxes", async () => {
    setProject(withForms);
    expect(await insertOrganizeosBlock(eventCard)).toBe(true);
    await cacheUpcoming(cachedResult(eventsBody));

    await vi.waitFor(() => {
      const block = readBlock(getRoot("Event Card").id);

      expect(block.collectionData).toEqual(eventsBody.data.slice(0, 1));
      expect(block.timeZone(0)).toBe(eventsBody.data[0].timezone);
      expect(block.href(0)).toBe(`/events/${eventsBody.data[0].slug}`);
      expect(block.reloadDocument(0)).toBe(true);
      expect(block.items.some((key) => key.includes("[1]"))).toBe(false);
      expect(block.emptyShown).toBe(false);
    });

    await cacheUpcoming(cachedResult({ data: [] }));
    await vi.waitFor(() => {
      const block = readBlock(getRoot("Event Card").id);
      expect(block.collectionData).toEqual([]);
      expect(block.emptyShown).toBe(true);
    });

    await cacheUpcoming(cachedResult({ error: "unavailable" }, 503));
    await vi.waitFor(() => {
      const block = readBlock(getRoot("Event Card").id);
      expect(block.collectionData).toEqual([]);
      expect(block.unavailableShown).toBe(true);
    });
  });

  test("the builder's loader requests Upcoming Events for the page, and nothing else", async () => {
    setProject(withoutUpcoming);
    expect(await insertOrganizeosBlock(eventList)).toBe(true);
    loaderFetch.mockImplementation(async (_url: string, init: RequestInit) => {
      const requests = JSON.parse(String(init.body)) as ResourceRequest[];
      return {
        ok: true,
        json: async () =>
          requests.map((request) => [
            getResourceKey(request),
            cachedResult(eventsBody),
          ]),
      };
    });

    vi.useFakeTimers();
    const unsubscribe = subscribeResources();
    await vi.advanceTimersByTimeAsync(1000);

    expect(loaderFetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(loaderFetch.mock.calls[0][1].body)).toEqual([
      {
        name: "Upcoming Events",
        method: "get",
        url: "https://staging.example.org/api/public/v1/events?upcoming=true",
        searchParams: [],
        headers: [{ name: "Authorization", value: "Bearer osk_eventstoken" }],
      },
    ]);
    // read before the plan is unsubscribed, which empties it
    await vi.waitFor(() =>
      expect(readBlock(getRoot("Event List").id).collectionData).toEqual(
        eventsBody.data
      )
    );
    unsubscribe();
  });

  test("one undo removes the Event List, its binding and the Upcoming Events Resource it created", async () => {
    setProject(withoutUpcoming);
    const before = getStores();
    const depth = undoDepth();

    expect(await insertOrganizeosBlock(eventList)).toBe(true);
    expect(undoDepth()).toBe(depth + 1);
    emitCommand("undo");

    expect(getStores()).toEqual(before);
  });

  test("refuses, writing nothing, when Events is missing", async () => {
    setProject({
      ...withoutUpcoming,
      resources: withoutUpcoming.resources.filter(
        (resource) => resource.id !== events.resourceId
      ),
    });
    const before = getStores();

    expect(await insertOrganizeosBlock(eventCard)).toBe(false);

    expectNothingWritten(before);
    expect(toastError).toHaveBeenCalledWith(
      "Cannot add Event Card: this site's link to your organization's data was removed or changed. Contact OrganizeOS support to restore it."
    );
  });

  test("every expression the table binds is a valid expression of the binding's variable", () => {
    const variable = encodeDataSourceVariable("binding-id");
    let checked = 0;
    for (const [key, entry] of organizeosBlockData) {
      for (const bind of entry.binds) {
        expect(
          lintExpression({
            expression: bind.value(variable),
            availableVariables: new Set([variable]),
          }),
          `${key} ${bind.instance}.${bind.prop}`
        ).toEqual([]);
        // and may run while org script is paused
        expect(
          expressionMayRun(bind.value(variable)),
          `${key} ${bind.instance}.${bind.prop}`
        ).toBe(true);
        checked += 1;
      }
    }
    // the Signup Form's one bind, the Event List's and Event Card's three
    // each, and the RSVP Form's one
    expect(checked).toBeGreaterThanOrEqual(8);
  });
});

describe("the inserted RSVP Form", () => {
  const rsvpForm = "@organizeos/site-components:RsvpForm";
  const eventList = "@organizeos/site-components:EventList";
  const cachedResult = (data: unknown, status = 200) => ({
    ok: status >= 200 && status < 300,
    status,
    statusText: "",
    data,
  });
  const cacheEvents = async (result?: unknown) => {
    const request = await computeResourceRequest(eventsResource, new Map());
    $resourcesCache.set(
      new Map(result === undefined ? [] : [[getResourceKey(request), result]])
    );
  };
  const getRoots = () =>
    [...$instances.get().values()].filter(
      (instance) => instance.component === rsvpForm
    );
  // the root's `data`, as the canvas computes it
  const getRootData = (root: Instance) =>
    $propValuesByInstanceSelector
      .get()
      .get(getInstanceKey([root.id, "bodyId"]))
      ?.get("data");
  const withoutCatalogExtras = () => ({
    resources: provisioned.resources.filter(
      (resource) =>
        resource.id !== forms.resourceId &&
        resource.id !== upcomingEvents.resourceId
    ),
    dataSources: [] as DataSource[],
  });

  test("brings an Events binding scoped to its root, never page-wide, and binds data to its body", async () => {
    setProject(withForms);

    expect(await insertOrganizeosBlock(rsvpForm)).toBe(true);

    const [root, ...others] = getRoots();
    expect(others).toEqual([]);
    expect($instances.get().get("bodyId")?.children).toEqual([
      { type: "id", value: root.id },
    ]);
    expect(getResourceBindings()).toEqual([
      {
        type: "resource",
        id: expect.any(String),
        scopeInstanceId: root.id,
        name: "OrganizeOS Events",
        resourceId: events.resourceId,
      },
    ]);
    const [binding] = getResourceBindings();
    expect(getInstanceProps(root.id, "data")).toEqual([
      {
        id: expect.any(String),
        instanceId: root.id,
        name: "data",
        type: "expression",
        value: `${encodeDataSourceVariable(binding.id)}.data`,
      },
    ]);
    // the template's rsvpState variable and the binding, and nothing at :root
    // or on the page
    expect(
      [...$dataSources.get().values()].map((dataSource) => [
        dataSource.type,
        dataSource.scopeInstanceId,
      ])
    ).toEqual([
      ["variable", root.id],
      ["resource", root.id],
    ]);
    // the template binds the state, and the insert adds the data and the
    // designer picks the event: no record is set
    expect(getInstanceProps(root.id, "record")).toEqual([]);
    expect(
      [...$props.get().values()]
        .filter((prop) => prop.instanceId === root.id)
        .map((prop) => prop.name)
        .sort()
    ).toEqual(["data", "onStateChange", "state"]);
  });

  test("uses the Events Resource as it is and creates no Resource, with neither Forms nor Upcoming Events in the project", async () => {
    const project = withoutCatalogExtras();
    setProject(project);

    expect(await insertOrganizeosBlock(rsvpForm)).toBe(true);

    expect([...$resources.get().values()]).toEqual(project.resources);
    expect($resources.get().get(events.resourceId)).toBe(eventsResource);
    expect(getResourceBindings()).toEqual([
      expect.objectContaining({ resourceId: events.resourceId }),
    ]);
    expect(toastError).not.toHaveBeenCalled();
  });

  test("gives each RSVP Form a binding of its own, of the same Events Resource", async () => {
    setProject(withForms);

    expect(await insertOrganizeosBlock(rsvpForm)).toBe(true);
    expect(await insertOrganizeosBlock(rsvpForm)).toBe(true);

    const roots = getRoots();
    expect(roots).toHaveLength(2);
    const bindings = getResourceBindings();
    expect(bindings.map((binding) => binding.scopeInstanceId).sort()).toEqual(
      roots.map((root) => root.id).sort()
    );
    expect(new Set(bindings.map((binding) => binding.id)).size).toBe(2);
    expect(bindings.map((binding) => binding.resourceId)).toEqual([
      events.resourceId,
      events.resourceId,
    ]);
    expect($resources.get().size).toBe(withForms.resources.length);
    for (const root of roots) {
      const binding = bindings.find(
        (item) => item.scopeInstanceId === root.id
      ) as DataSource;
      expect(getInstanceProps(root.id, "data")[0]).toMatchObject({
        value: `${encodeDataSourceVariable(binding.id)}.data`,
      });
    }
  });

  test("the root's data is the Events body once the loader has it, and nothing before", async () => {
    setProject(withForms);
    expect(await insertOrganizeosBlock(rsvpForm)).toBe(true);
    const [root] = getRoots();

    await cacheEvents();
    // the root's values are computed, and its data is not among them
    await vi.waitFor(() =>
      expect(
        $propValuesByInstanceSelector
          .get()
          .get(getInstanceKey([root.id, "bodyId"]))
      ).toBeDefined()
    );
    expect(getRootData(root)).toBeUndefined();

    await cacheEvents(cachedResult(eventsBody));
    await vi.waitFor(() => expect(getRootData(root)).toEqual(eventsBody));
    // the fixture has the event with shifts and questions the form reads
    expect(eventsBody.data.some((event) => event.shifts.length > 0)).toBe(true);
    expect(eventsBody.data.some((event) => event.questions.length > 0)).toBe(
      true
    );
  });

  test.each([
    ["a 503", cachedResult({ error: "unavailable" }, 503)],
    [
      "a 429, with its retryAfter",
      cachedResult({ error: "rate_limited", retryAfter: 30 }, 429),
    ],
    ["a 401", cachedResult({ error: "unauthorized" }, 401)],
  ])(
    "the root's data is the error body after %s, which the form reads as no data",
    async (_case, result) => {
      setProject(withForms);
      expect(await insertOrganizeosBlock(rsvpForm)).toBe(true);
      const [root] = getRoots();

      await cacheEvents(result);

      await vi.waitFor(() => expect(getRootData(root)).toEqual(result.data));
      const data = getRootData(root);
      expect(Array.isArray((data as { data?: unknown }).data)).toBe(false);
    }
  );

  test("the builder's loader requests Events for the page, and nothing else", async () => {
    setProject(withForms);
    expect(await insertOrganizeosBlock(rsvpForm)).toBe(true);
    loaderFetch.mockImplementation(async (_url: string, init: RequestInit) => {
      const requests = JSON.parse(String(init.body)) as ResourceRequest[];
      return {
        ok: true,
        json: async () =>
          requests.map((request) => [
            getResourceKey(request),
            cachedResult(eventsBody),
          ]),
      };
    });

    vi.useFakeTimers();
    const unsubscribe = subscribeResources();
    await vi.advanceTimersByTimeAsync(1000);

    expect(loaderFetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(loaderFetch.mock.calls[0][1].body)).toEqual([
      {
        name: "Events",
        method: "get",
        url: "https://staging.example.org/api/public/v1/events",
        searchParams: [],
        headers: [{ name: "Authorization", value: "Bearer osk_eventstoken" }],
      },
    ]);
    // read before the plan is unsubscribed, which empties it
    await vi.waitFor(() =>
      expect(getRootData(getRoots()[0])).toEqual(eventsBody)
    );
    unsubscribe();
  });

  test("an RSVP Form and an Event List on one page each bring a binding of their own Resource, scoped to their own root", async () => {
    setProject(withForms);
    expect(await insertOrganizeosBlock(rsvpForm)).toBe(true);
    // the insert selects the block it added, and the next goes inside the
    // selection: the designer clicks the page body to add a sibling
    selectInstance(["bodyId"]);
    expect(await insertOrganizeosBlock(eventList)).toBe(true);

    const [form] = getRoots();
    const [list] = [...$instances.get().values()].filter(
      (instance) => instance.label === "Event List"
    );
    expect($instances.get().get("bodyId")?.children).toEqual([
      { type: "id", value: form.id },
      { type: "id", value: list.id },
    ]);
    expect(
      getResourceBindings().map((binding) => [
        binding.name,
        binding.scopeInstanceId,
        binding.resourceId,
      ])
    ).toEqual([
      ["OrganizeOS Events", form.id, events.resourceId],
      ["OrganizeOS Upcoming Events", list.id, upcomingEvents.resourceId],
    ]);
  });

  test("one undo removes the RSVP Form and its binding, and a Resource it did not create is left", async () => {
    setProject(withForms);
    const before = getStores();
    const depth = undoDepth();

    expect(await insertOrganizeosBlock(rsvpForm)).toBe(true);
    expect(undoDepth()).toBe(depth + 1);
    emitCommand("undo");

    expect(getStores()).toEqual(before);
  });

  test.each([
    [
      "Events is missing",
      {
        ...withForms,
        resources: withForms.resources.filter(
          (resource) => resource.id !== events.resourceId
        ),
      },
    ],
    [
      "Events has no Authorization header",
      {
        ...withForms,
        resources: withForms.resources.map((resource) =>
          resource.id === events.resourceId
            ? { ...resource, headers: [] }
            : resource
        ),
      },
    ],
    [
      "Events has a blank Authorization header",
      {
        ...withForms,
        resources: withForms.resources.map((resource) =>
          resource.id === events.resourceId
            ? {
                ...resource,
                headers: [{ name: "Authorization", value: `""` }],
              }
            : resource
        ),
      },
    ],
  ])("refuses, writing nothing, when %s", async (_case, project) => {
    setProject(project);
    const before = getStores();

    expect(await insertOrganizeosBlock(rsvpForm)).toBe(false);

    expectNothingWritten(before);
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(toastError).toHaveBeenCalledWith(
      "Cannot add RSVP Form: this site's link to your organization's data was removed or changed. Contact OrganizeOS support to restore it."
    );
  });

  test("refuses, writing nothing, for a denied org", async () => {
    setProject(withForms, { blocksEnabled: false });
    const before = getStores();

    expect(await insertOrganizeosBlock(rsvpForm)).toBe(false);

    expectNothingWritten(before);
    expect(toastError).toHaveBeenCalledWith(
      "Cannot add RSVP Form: OrganizeOS blocks are not available for this site yet."
    );
  });

  test("the inserted form satisfies the content model: every part is allowed where the template puts it", async () => {
    setProject(withForms);
    expect(await insertOrganizeosBlock(rsvpForm)).toBe(true);
    const [root] = getRoots();
    const errors: string[] = [];

    expect(
      isTreeSatisfyingContentModel({
        instances: $instances.get(),
        props: $props.get(),
        metas: $registeredComponentMetas.get(),
        instanceSelector: [root.id, "bodyId"],
        onError: (message) => errors.push(message),
      }),
      errors.join("\n")
    ).toBe(true);
    expect(errors).toEqual([]);
    // and it holds all of the form's parts
    const components = new Set(
      [...$instances.get().values()].map((instance) => instance.component)
    );
    for (const part of [
      "Field",
      "FieldLabel",
      "FieldInput",
      "FieldMessage",
      "SubmitButton",
      "Guests",
      "ShiftOptions",
      "Questions",
      "EmailConsent",
    ]) {
      expect(components, part).toContain(`@organizeos/site-components:${part}`);
    }
  });

  describe("the shared tokens", () => {
    const getTokens = (name: string) =>
      [...$styleSources.get().values()].filter(
        (source) => source.type === "token" && source.name.startsWith(name)
      );
    const descendantsOf = (component: string) => {
      const instances = $instances.get();
      const [part] = [...instances.values()].filter(
        (instance) => instance.component === component
      );
      return part.children.flatMap((child) =>
        child.type === "id" ? [instances.get(child.value) as Instance] : []
      );
    };
    const tokensOf = (instance: Instance) =>
      $styleSourceSelections.get().get(instance.id)?.values ?? [];

    test("the inner controls of Guests, Shift Options and Questions wear the same OS tokens as the Fields", async () => {
      setProject(withForms);
      expect(await insertOrganizeosBlock(rsvpForm)).toBe(true);

      for (const name of ["OS Field", "OS Input", "OS Button", "OS Message"]) {
        expect(getTokens(name), name).toHaveLength(1);
      }
      const [input] = getTokens("OS Input");
      const [button] = getTokens("OS Button");
      const [message] = getTokens("OS Message");
      const fieldInputs = [...$instances.get().values()].filter(
        (instance) =>
          instance.component === "@organizeos/site-components:FieldInput"
      );
      expect(fieldInputs).toHaveLength(4);
      for (const instance of fieldInputs) {
        expect(tokensOf(instance)).toEqual([input.id]);
      }
      for (const part of ["Guests", "ShiftOptions", "Questions"]) {
        const descendants = descendantsOf(
          `@organizeos/site-components:${part}`
        );
        expect(
          descendants.map((instance) => [
            instance.component,
            getInstanceProps(instance.id, "selector")[0]?.value,
            tokensOf(instance),
          ]),
          part
        ).toEqual([
          [
            "ws:descendant",
            " :is(input:not([type=checkbox]):not([type=radio]), select, textarea)",
            [input.id],
          ],
          ["ws:descendant", " button", [button.id]],
          ["ws:descendant", " [data-message]", [message.id]],
        ]);
      }
    });

    test("a Signup Form inserted after an RSVP Form, and the other way round, adds no second token", async () => {
      setProject(withForms);
      expect(await insertOrganizeosBlock(rsvpForm)).toBe(true);
      expect(await insertOrganizeosBlock(signupForm)).toBe(true);
      expect(await insertOrganizeosBlock(rsvpForm)).toBe(true);

      for (const name of [
        "OS Form Heading",
        "OS Field",
        "OS Input",
        "OS Button",
        "OS Message",
        // the Signup Form's state boxes
        "OS Success Message",
        "OS Error Message",
      ]) {
        expect(getTokens(name), name).toHaveLength(1);
      }
      expect(getTokens("OS ").map((source) => source.type)).toHaveLength(7);
    });

    test("a second RSVP Form after OS Input was restyled uses the restyled token, on its inner controls too", async () => {
      setProject(withForms);
      expect(await insertOrganizeosBlock(rsvpForm)).toBe(true);
      const [input] = getTokens("OS Input");
      const restyled = { type: "rgb", r: 255, g: 0, b: 0, alpha: 1 } as const;
      const styles = new Map($styles.get());
      for (const [key, style] of styles) {
        if (
          style.styleSourceId === input.id &&
          style.property === "backgroundColor"
        ) {
          styles.set(key, { ...style, value: restyled });
        }
      }
      $styles.set(styles);

      expect(await insertOrganizeosBlock(rsvpForm)).toBe(true);

      expect(getRoots()).toHaveLength(2);
      expect(getTokens("OS Input")).toEqual([input]);
      expect(getTokens("OS Input-1")).toEqual([]);
      const inputDescendants = [...$instances.get().values()].filter(
        (instance) =>
          instance.component === "ws:descendant" &&
          getInstanceProps(instance.id, "selector")[0]
            ?.value?.toString()
            .startsWith(" :is(")
      );
      // three parts in each of two forms
      expect(inputDescendants).toHaveLength(6);
      for (const instance of inputDescendants) {
        expect(tokensOf(instance)).toEqual([input.id]);
      }
      expect(
        [...$styles.get().values()].filter(
          (style) =>
            style.styleSourceId === input.id &&
            style.property === "backgroundColor"
        )
      ).toEqual([expect.objectContaining({ value: restyled })]);
    });
  });
});

describe("completeOrganizeosFragment", () => {
  const presets = {
    presetIds: { events, forms, upcomingEvents, products, fundraisers },
    resources: new Map(provisioned.resources.map((item) => [item.id, item])),
  };

  test("leaves the registered template unbound, and names the Forms Resource", () => {
    const template = getComponentTemplateData(signupForm);
    const props = template.props;

    const completion = completeOrganizeosFragment({
      component: signupForm,
      fragment: template,
      ...presets,
    });

    expect(completion).toEqual({
      status: "ready",
      fragment: expect.anything(),
      binding: {
        resourceId: forms.resourceId,
        resource: undefined,
        name: "OrganizeOS Forms",
        binds: [
          {
            instanceId: template.instances[0].id,
            prop: "data",
            value: expect.any(Function),
          },
        ],
      },
    });
    // the bind turns the binding's variable into the root's `data` expression
    expect(
      completion.status === "ready" &&
        completion.binding?.binds[0].value("$ws$dataSource$x")
    ).toBe("$ws$dataSource$x.data");
    expect(template.props).toBe(props);
    expect(template.props.some((prop) => prop.name === "data")).toBe(false);
  });

  test("adds the Forms Resource a project lacks as provisioning builds it", () => {
    const completion = completeOrganizeosFragment({
      component: signupForm,
      fragment: getComponentTemplateData(signupForm),
      presetIds: { events, forms, upcomingEvents, products, fundraisers },
      resources: new Map(withoutForms.resources.map((item) => [item.id, item])),
    });

    expect(completion).toEqual({
      status: "ready",
      fragment: expect.anything(),
      binding: expect.objectContaining({
        resourceId: forms.resourceId,
        resource: expectedFormsResource,
      }),
    });
  });

  test("drops a data prop the template binds by name", () => {
    const template = getComponentTemplateData(signupForm);
    const rootId = template.instances[0].id;
    const byName = {
      ...template,
      props: [
        ...template.props,
        {
          id: "by-name",
          instanceId: rootId,
          name: "data",
          type: "expression" as const,
          value: "Forms.data",
        },
      ],
    };

    const completion = completeOrganizeosFragment({
      component: signupForm,
      fragment: byName,
      ...presets,
    });

    expect(
      completion.status === "ready" &&
        completion.fragment.props.filter((prop) => prop.name === "data")
    ).toEqual([]);
  });

  test("orders each selection's local styles ahead of its tokens", () => {
    const eventList = "@organizeos/site-components:EventList";
    const template = getComponentTemplateData(eventList);
    const types = (
      fragment: typeof template,
      selection: (typeof template.styleSourceSelections)[number]
    ) =>
      selection.values.map(
        (id) => fragment.styleSources.find((source) => source.id === id)?.type
      );
    // upstream's renderer lists the tokens first
    expect(
      template.styleSourceSelections.some(
        (selection) => types(template, selection)[0] === "token"
      )
    ).toBe(true);

    const completion = completeOrganizeosFragment({
      component: eventList,
      fragment: template,
      ...presets,
    });

    expect(completion.status).toBe("ready");
    const { fragment } = completion as { fragment: typeof template };
    for (const selection of fragment.styleSourceSelections) {
      const order = types(fragment, selection);
      expect(order).toEqual([
        ...order.filter((type) => type === "local"),
        ...order.filter((type) => type !== "local"),
      ]);
    }
  });

  test("leaves a fragment whose root reads no platform data alone", () => {
    const fragment = getComponentTemplateData("Box");
    expect(
      completeOrganizeosFragment({
        component: "Box",
        fragment,
        presetIds: { events, forms, upcomingEvents, products, fundraisers },
        resources: new Map(),
      })
    ).toEqual({ status: "ready", fragment });
  });

  // A site template renders a page as one fragment, so the apply routine
  // completes each placed block through a view of it: the page's instances with
  // the block's root as the only child, and the block's ids prefixed by it.
  describe("a block placed by a site template", () => {
    const eventCard = "@organizeos/site-components:EventCard";
    const placementId = "featured";
    const instanceIdPrefix = `${placementId}:`;
    const getPlacedBlock = () => {
      const { placeBlock } = createBlockPlacer();
      // ordered as renderSiteTemplate orders a page, local styles first
      const page = localStylesFirst(
        renderTemplate(
          <ws.element ws:tag="body">
            {placeBlock(eventCard, placementId)}
          </ws.element>
        )
      );
      return {
        ...page,
        children: [{ type: "id" as const, value: placementId }],
      };
    };

    test("completes a block placed with a prefix", () => {
      const completion = completeOrganizeosFragment({
        component: eventCard,
        fragment: getPlacedBlock(),
        instanceIdPrefix,
        ...presets,
      });

      expect(completion).toEqual({
        status: "ready",
        fragment: expect.anything(),
        binding: {
          resourceId: upcomingEvents.resourceId,
          resource: undefined,
          name: "OrganizeOS Upcoming Events",
          binds: [
            {
              instanceId: "featured:events",
              prop: "data",
              value: expect.any(Function),
            },
            {
              instanceId: "featured:empty",
              prop: "data-ws-show",
              value: expect.any(Function),
            },
            {
              instanceId: "featured:unavailable",
              prop: "data-ws-show",
              value: expect.any(Function),
            },
          ],
        },
      });
    });

    test("a prefixed block whose root is missing is refused", () => {
      const completion = completeOrganizeosFragment({
        component: eventCard,
        fragment: {
          ...getPlacedBlock(),
          children: [{ type: "id", value: "not-in-the-fragment" }],
        },
        instanceIdPrefix,
        ...presets,
      });

      expect(completion).toEqual({ status: "refused" });
    });

    test("a block with no entry is returned as it is, prefix or not", () => {
      const fragment = getPlacedBlock();

      expect(
        completeOrganizeosFragment({
          component: plainBlock,
          fragment,
          instanceIdPrefix,
          ...presets,
        })
      ).toEqual({ status: "ready", fragment });
    });

    test("without a prefix, a fragment whose root is missing is returned as it is", () => {
      const fragment = {
        ...getPlacedBlock(),
        children: [{ type: "id" as const, value: "not-in-the-fragment" }],
      };

      expect(
        completeOrganizeosFragment({
          component: eventCard,
          fragment,
          ...presets,
        })
      ).toEqual({ status: "ready", fragment });
    });
  });
});

describe("Rotating Tabs", () => {
  const rotatingTabs = "@organizeos/site-components:RotatingTabs";
  const radix = "@webstudio-is/sdk-components-react-radix";
  const getTabsRoots = () =>
    [...$instances.get().values()].filter(
      (instance) => instance.component === `${radix}:Tabs`
    );

  test("inserts unbound: no catalog data, no Resource and no binding, only its own activeTab variable", async () => {
    // a project missing every catalog Resource: the block reads none of them
    setProject({ resources: [], dataSources: [] });
    const resources = $resources.get();

    expect(await insertOrganizeosBlock(rotatingTabs)).toBe(true);

    const [root, ...others] = getTabsRoots();
    expect(others).toEqual([]);
    expect($instances.get().get("bodyId")?.children).toEqual([
      { type: "id", value: root.id },
    ]);
    expect($resources.get()).toBe(resources);
    const dataSources = [...$dataSources.get().values()];
    expect(dataSources).toEqual([
      {
        type: "variable",
        id: expect.any(String),
        scopeInstanceId: root.id,
        name: "activeTab",
        value: { type: "string", value: "0" },
      },
    ]);
    const variable = encodeDataSourceVariable(dataSources[0].id);
    const [control] = [...$instances.get().values()].filter(
      (instance) =>
        instance.component === "@organizeos/site-components:RotationControl"
    );
    const propsOf = (instanceId: string) =>
      [...$props.get().values()]
        .filter((prop) => prop.instanceId === instanceId)
        .map(({ name, type, value }) => ({ name, type, value }));
    expect(propsOf(root.id)).toEqual([
      { name: "value", type: "expression", value: variable },
    ]);
    expect(propsOf(control.id)).toEqual([
      { name: "value", type: "expression", value: variable },
      {
        name: "onValueChange",
        type: "action",
        value: [
          { type: "execute", args: ["value"], code: `${variable} = value` },
        ],
      },
    ]);
    expect(toastError).not.toHaveBeenCalled();
  });

  test("the inserted section satisfies the content model with upstream's Radix metas registered", async () => {
    setProject(withForms);
    expect(await insertOrganizeosBlock(rotatingTabs)).toBe(true);
    const [root] = getTabsRoots();
    const errors: string[] = [];

    expect(
      isTreeSatisfyingContentModel({
        instances: $instances.get(),
        props: $props.get(),
        metas: $registeredComponentMetas.get(),
        instanceSelector: [root.id, "bodyId"],
        onError: (message) => errors.push(message),
      }),
      errors.join("\n")
    ).toBe(true);
    expect(errors).toEqual([]);
    // the control is a child of the Tabs, before its list
    expect(
      root.children.map((child) => $instances.get().get(child.value)?.component)
    ).toEqual([
      "@organizeos/site-components:RotationControl",
      `${radix}:TabsList`,
      `${radix}:TabsContent`,
      `${radix}:TabsContent`,
      `${radix}:TabsContent`,
    ]);
  });
});

describe("Marquee", () => {
  const namespace = "@organizeos/site-components";
  const marquee = `${namespace}:Marquee`;
  const getMarqueeRoots = () =>
    [...$instances.get().values()].filter(
      (instance) => instance.component === marquee
    );

  test("inserts unbound: no catalog data, no Resource, no variable and no binding", async () => {
    // a project missing every catalog Resource: the block reads none of them
    setProject({ resources: [], dataSources: [] });
    const resources = $resources.get();

    expect(await insertOrganizeosBlock(marquee)).toBe(true);

    const [root, ...others] = getMarqueeRoots();
    expect(others).toEqual([]);
    expect($instances.get().get("bodyId")?.children).toEqual([
      { type: "id", value: root.id },
    ]);
    expect($resources.get()).toBe(resources);
    expect([...$dataSources.get().values()]).toEqual([]);
    expect(
      [...$props.get().values()].filter(
        (prop) => prop.type === "expression" || prop.type === "action"
      )
    ).toEqual([]);
    expect(toastError).not.toHaveBeenCalled();
  });

  test("the inserted section satisfies the content model with the package's metas", async () => {
    setProject(withForms);
    expect(await insertOrganizeosBlock(marquee)).toBe(true);
    const [root] = getMarqueeRoots();
    const errors: string[] = [];

    expect(
      isTreeSatisfyingContentModel({
        instances: $instances.get(),
        props: $props.get(),
        metas: $registeredComponentMetas.get(),
        instanceSelector: [root.id, "bodyId"],
        onError: (message) => errors.push(message),
      }),
      errors.join("\n")
    ).toBe(true);
    expect(errors).toEqual([]);
    // the Pause button first, then the track of five plain items
    const componentOf = (id: string) => $instances.get().get(id)?.component;
    expect(root.children.map((child) => componentOf(child.value))).toEqual([
      `${namespace}:MarqueePauseButton`,
      `${namespace}:MarqueeTrack`,
    ]);
    const track = $instances.get().get(root.children[1].value);
    expect(track?.children.map((child) => componentOf(child.value))).toEqual(
      Array.from({ length: 5 }, () => "ws:element")
    );
  });

  test("the content model refuses a Marquee Track outside a Marquee", async () => {
    setProject(withForms);
    expect(await insertOrganizeosBlock(marquee)).toBe(true);
    const [root] = getMarqueeRoots();
    const trackId = root.children[1].value;
    const instances = new Map($instances.get());
    // the track moved up to the body, beside its Marquee
    instances.set("bodyId", {
      ...instances.get("bodyId")!,
      children: [
        { type: "id", value: root.id },
        { type: "id", value: trackId },
      ],
    });
    instances.set(root.id, { ...root, children: [root.children[0]] });

    expect(
      isTreeSatisfyingContentModel({
        instances,
        props: $props.get(),
        metas: $registeredComponentMetas.get(),
        instanceSelector: [trackId, "bodyId"],
      })
    ).toBe(false);
  });
});

describe("Convergence Field", () => {
  const namespace = "@organizeos/site-components";
  const field = `${namespace}:ConvergenceField`;
  const getFieldRoots = () =>
    [...$instances.get().values()].filter(
      (instance) => instance.component === field
    );

  test("inserts unbound, with no props: the runtime's defaults apply", async () => {
    setProject({ resources: [], dataSources: [] });
    const resources = $resources.get();

    expect(await insertOrganizeosBlock(field)).toBe(true);

    const [root, ...others] = getFieldRoots();
    expect(others).toEqual([]);
    expect($instances.get().get("bodyId")?.children).toEqual([
      { type: "id", value: root.id },
    ]);
    expect($resources.get()).toBe(resources);
    expect([...$dataSources.get().values()]).toEqual([]);
    expect([...$props.get().values()]).toEqual([]);
    expect(toastError).not.toHaveBeenCalled();
  });

  test("the inserted section satisfies the content model, and so does any element added inside it", async () => {
    setProject(withForms);
    expect(await insertOrganizeosBlock(field)).toBe(true);
    const [root] = getFieldRoots();
    const check = () => {
      const errors: string[] = [];
      const satisfied = isTreeSatisfyingContentModel({
        instances: $instances.get(),
        props: $props.get(),
        metas: $registeredComponentMetas.get(),
        instanceSelector: [root.id, "bodyId"],
        onError: (message) => errors.push(message),
      });
      return { satisfied, errors };
    };
    expect(check()).toEqual({ satisfied: true, errors: [] });
    // the content Box, holding a heading and a line of text
    const componentOf = (id: string) => $instances.get().get(id)?.component;
    expect(root.children.map((child) => componentOf(child.value))).toEqual([
      "ws:element",
    ]);

    // a designer's Box beside the content
    const instances = new Map($instances.get());
    instances.set("added-box", {
      type: "instance",
      id: "added-box",
      component: "Box",
      children: [],
    });
    instances.set(root.id, {
      ...root,
      children: [...root.children, { type: "id", value: "added-box" }],
    });
    $instances.set(instances);
    expect(check()).toEqual({ satisfied: true, errors: [] });
  });
});

describe("Rich Text", () => {
  const namespace = "@organizeos/site-components";
  const richText = `${namespace}:RichText`;
  const getRichTextRoots = () =>
    [...$instances.get().values()].filter(
      (instance) => instance.component === richText
    );

  test("inserts unbound: no catalog data, no Resource, no variable and no binding; a designer binds value", async () => {
    setProject({ resources: [], dataSources: [] });
    const resources = $resources.get();

    expect(await insertOrganizeosBlock(richText)).toBe(true);

    const [root, ...others] = getRichTextRoots();
    expect(others).toEqual([]);
    expect($instances.get().get("bodyId")?.children).toEqual([
      { type: "id", value: root.id },
    ]);
    expect($resources.get()).toBe(resources);
    expect([...$dataSources.get().values()]).toEqual([]);
    // only the descendants' selectors
    expect(
      [...$props.get().values()].filter((prop) => prop.name !== "selector")
    ).toEqual([]);
    expect(toastError).not.toHaveBeenCalled();
  });

  test("the inserted block satisfies the content model: its children are its descendants", async () => {
    setProject(withForms);
    expect(await insertOrganizeosBlock(richText)).toBe(true);
    const [root] = getRichTextRoots();
    const errors: string[] = [];
    expect(
      isTreeSatisfyingContentModel({
        instances: $instances.get(),
        props: $props.get(),
        metas: $registeredComponentMetas.get(),
        instanceSelector: [root.id, "bodyId"],
        onError: (message) => errors.push(message),
      }),
      errors.join("\n")
    ).toBe(true);
    expect(
      root.children.map((child) => $instances.get().get(child.value)?.component)
    ).toEqual(Array.from({ length: 17 }, () => "ws:descendant"));
  });
});

const productsId = products.resourceId;

describe("the Shop blocks", () => {
  const productGrid = "@organizeos/site-components:ProductGrid";
  const productCard = "@organizeos/site-components:ProductCard";
  const base = "https://staging.example.org/api/public/v1";
  // the Products catalog Resource as both writers write it
  const expectedProductsResource: Resource = {
    id: productsId,
    name: "Products",
    method: "get",
    url: `"${base}/products"`,
    headers: [{ name: "Authorization", value: `"Bearer osk_eventstoken"` }],
  };
  const withoutProducts = {
    resources: provisioned.resources.filter(
      (resource) => resource.id !== productsId
    ),
    dataSources: [] as DataSource[],
  };
  const withProducts = {
    resources: provisioned.resources,
    dataSources: [] as DataSource[],
  };
  const getRoots = (component: string) =>
    [...$instances.get().values()].filter(
      (instance) => instance.component === component
    );
  const byIdPrefix = (rootId: string, label: string) => {
    const found: Instance[] = [];
    const visit = (id: string) => {
      const instance = $instances.get().get(id);
      if (instance === undefined) {
        return;
      }
      if (instance.label === label) {
        found.push(instance);
      }
      for (const child of instance.children) {
        if (child.type === "id") {
          visit(child.value);
        }
      }
    };
    visit(rootId);
    return found;
  };
  const expressionOn = (instanceId: string, name: string) =>
    getInstanceProps(instanceId, name).map((prop) => prop.value);

  test("the Products ids agree with provisioning's", () => {
    expect(
      provisioned.resources.find((resource) => resource.id === productsId)
    ).toEqual(expectedProductsResource);
    expect(isOrganizeosCatalogResourceId(productsId)).toBe(true);
  });

  test("a Product Grid into a build without Products creates it, brings its own binding and binds four props by id", async () => {
    setProject(withoutProducts);
    const depth = undoDepth();
    expect(await insertOrganizeosBlock(productGrid)).toBe(true);
    expect(undoDepth()).toBe(depth + 1);

    const [root] = getRoots(productGrid);
    expect($resources.get().get(productsId)).toEqual(expectedProductsResource);
    const bindings = getResourceBindings();
    expect(bindings).toEqual([
      {
        type: "resource",
        id: expect.any(String),
        scopeInstanceId: root.id,
        name: "OrganizeOS Products",
        resourceId: productsId,
      },
    ]);
    expect(isOrganizeosCatalogResourceId(bindings[0].id)).toBe(false);
    const v = encodeDataSourceVariable(bindings[0].id);
    const [collection] = byIdPrefix(root.id, "Products");
    const [empty] = byIdPrefix(root.id, "No products");
    const [unavailable] = byIdPrefix(root.id, "Products unavailable");
    const [shopAll] = byIdPrefix(root.id, "Shop all");
    expect(expressionOn(collection.id, "data")).toEqual([
      `(${v}.ok === true ? ${v}.data.data.slice(0, 6) : [])`,
    ]);
    expect(expressionOn(empty.id, "data-ws-show")).toEqual([
      `${v}.ok === true && ${v}.data.data.length === 0`,
    ]);
    expect(expressionOn(unavailable.id, "data-ws-show")).toEqual([
      `${v}.ok === false`,
    ]);
    expect(expressionOn(shopAll.id, "data-ws-show")).toEqual([
      `${v}.ok === true && ${v}.data.data.length > 0`,
    ]);
  });

  test("one undo removes the Product Grid, its binding and the Products Resource it created", async () => {
    setProject(withoutProducts);
    const before = getStores();
    expect(await insertOrganizeosBlock(productGrid)).toBe(true);
    emitCommand("undo");
    expect(getStores()).toEqual(before);
  });

  test("with Products present, the grid keeps it byte for byte", async () => {
    const custom = { ...expectedProductsResource };
    setProject({
      resources: [...withoutProducts.resources, custom],
      dataSources: [],
    });
    expect(await insertOrganizeosBlock(productGrid)).toBe(true);
    expect($resources.get().get(productsId)).toBe(custom);
  });

  test("a Product Card creates a Resource of its own, Newest, a binding of it and three binds, and no catalog Resource", async () => {
    setProject(withoutProducts);
    const depth = undoDepth();
    const before = new Set($resources.get().keys());
    expect(await insertOrganizeosBlock(productCard)).toBe(true);
    expect(undoDepth()).toBe(depth + 1);

    const [root] = getRoots(productCard);
    const added = [...$resources.get().values()].filter(
      (resource) => before.has(resource.id) === false
    );
    expect(added).toEqual([
      {
        id: expect.any(String),
        name: "Product",
        method: "get",
        url: `"${base}/products"`,
        headers: [{ name: "Authorization", value: `"Bearer osk_eventstoken"` }],
      },
    ]);
    expect(isOrganizeosCatalogResourceId(added[0].id)).toBe(false);
    expect($resources.get().has(productsId)).toBe(false);
    const bindings = getResourceBindings();
    expect(bindings).toEqual([
      {
        type: "resource",
        id: expect.any(String),
        scopeInstanceId: root.id,
        name: "OrganizeOS Product",
        resourceId: added[0].id,
      },
    ]);
    const v = encodeDataSourceVariable(bindings[0].id);
    const [collection] = byIdPrefix(root.id, "Products");
    const [empty] = byIdPrefix(root.id, "No product");
    const [unavailable] = byIdPrefix(root.id, "Products unavailable");
    expect(expressionOn(collection.id, "data")).toEqual([
      `(${v}.ok === true ? ${v}.data.data.slice(0, 1) : [])`,
    ]);
    expect(expressionOn(empty.id, "data-ws-show")).toEqual([
      `${v}.ok === true && ${v}.data.data.length === 0`,
    ]);
    expect(expressionOn(unavailable.id, "data-ws-show")).toEqual([
      `${v}.ok === false`,
    ]);
  });

  test("two Product Cards each bring a Resource of their own", async () => {
    setProject(withProducts);
    expect(await insertOrganizeosBlock(productCard)).toBe(true);
    selectInstance(["bodyId"]);
    expect(await insertOrganizeosBlock(productCard)).toBe(true);
    const ids = getResourceBindings().map((binding) => binding.resourceId);
    expect(new Set(ids).size).toBe(2);
    expect(ids).not.toContain(productsId);
  });

  test("one undo removes the Product Card, its binding and its own Resource", async () => {
    setProject(withProducts);
    const before = getStores();
    expect(await insertOrganizeosBlock(productCard)).toBe(true);
    emitCommand("undo");
    expect(getStores()).toEqual(before);
  });

  test.each([productGrid, productCard])(
    "%s refuses, writing nothing, without Events, without its token, or with an Events URL that is not provisioning's",
    async (block) => {
      const eventsWith = (change: Partial<Resource>) => ({
        resources: [
          ...withoutProducts.resources.filter(
            (resource) => resource.id !== events.resourceId
          ),
          { ...eventsResource, ...change },
        ],
        dataSources: [] as DataSource[],
      });
      for (const project of [
        {
          resources: withoutProducts.resources.filter(
            (resource) => resource.id !== events.resourceId
          ),
          dataSources: [] as DataSource[],
        },
        eventsWith({ headers: [] }),
        eventsWith({ url: "`${base}/events`" }),
      ]) {
        setProject(project);
        const before = getStores();
        expect(await insertOrganizeosBlock(block)).toBe(false);
        expectNothingWritten(before);
      }
      setProject(withoutProducts, { blocksEnabled: false });
      const before = getStores();
      expect(await insertOrganizeosBlock(block)).toBe(false);
      expectNothingWritten(before);
    }
  );

  test.each([
    [productGrid, "Product Grid"],
    [productCard, "Product Card"],
  ])(
    "%s is refused, writing nothing, while the Shop blocks switch is off",
    async (block, label) => {
      setProject(withoutProducts, { shopBlocksEnabled: false });
      const before = getStores();
      expect(await insertOrganizeosBlock(block)).toBe(false);
      expectNothingWritten(before);
      expect(toastError).toHaveBeenCalledWith(
        `Cannot add ${label}: OrganizeOS blocks are not available for this site yet.`
      );
    }
  );

  test("the switch gates the shop blocks only", async () => {
    setProject(withForms, { shopBlocksEnabled: false });
    expect(await insertOrganizeosBlock(signupForm)).toBe(true);
  });

  test.each([productGrid, productCard])(
    "%s writes no :root binding, and passes the catalog check",
    async (block) => {
      setProject(withoutProducts);
      expect(await insertOrganizeosBlock(block)).toBe(true);
      expect(
        getResourceBindings().filter(
          (binding) =>
            binding.scopeInstanceId === ROOT_INSTANCE_ID ||
            binding.scopeInstanceId === "bodyId"
        )
      ).toEqual([]);
      expect(toastError).not.toHaveBeenCalled();
    }
  );

  test.each([
    ["under a Body", false],
    ["under a Box", true],
  ])(
    "both blocks satisfy the content model %s: a card is a link holding a heading and a paragraph",
    async (_case, inBox) => {
      setProject(withProducts);
      if (inBox) {
        const data = renderData(
          <$.Body ws:id="bodyId">
            <$.Box ws:id="boxId"></$.Box>
          </$.Body>
        );
        $instances.set(data.instances);
        selectInstance(["boxId", "bodyId"]);
      }
      for (const block of [productGrid, productCard]) {
        if (inBox) {
          selectInstance(["boxId", "bodyId"]);
        } else {
          selectInstance(["bodyId"]);
        }
        expect(await insertOrganizeosBlock(block)).toBe(true);
        const [root] = getRoots(block);
        const errors: string[] = [];
        expect(
          isTreeSatisfyingContentModel({
            instances: $instances.get(),
            props: $props.get(),
            metas: $registeredComponentMetas.get(),
            instanceSelector: inBox
              ? [root.id, "boxId", "bodyId"]
              : [root.id, "bodyId"],
            onError: (message) => errors.push(message),
          }),
          errors.join("\n")
        ).toBe(true);
        expect(errors).toEqual([]);
      }
    }
  );

  test("a Product Grid dropped on the canvas inserts through here, bound", async () => {
    setProject(withoutProducts);
    expect(
      commitCanvasDragDrop({
        dragPayload: {
          origin: "panel",
          type: "insert",
          dragComponent: productGrid,
        },
        dropTarget: {
          itemSelector: ["bodyId"],
          placement: {
            closestChildIndex: 0,
            indexAdjustment: 0,
            childrenOrientation: { type: "vertical", reverse: false },
          },
          indexWithinChildren: 0,
        },
      })
    ).toBe(true);
    await vi.waitFor(() => expect(getRoots(productGrid)).toHaveLength(1));
    expect(getResourceBindings()).toEqual([
      expect.objectContaining({
        name: "OrganizeOS Products",
        resourceId: productsId,
      }),
    ]);
    expect(insertWebstudioComponentAt).not.toHaveBeenCalled();
  });

  test("the grid renders products.json: each card links its slug, and the lines follow the read", async () => {
    setProject(withProducts);
    expect(await insertOrganizeosBlock(productGrid)).toBe(true);
    const [root] = getRoots(productGrid);
    const [collection] = byIdPrefix(root.id, "Products");
    const [empty] = byIdPrefix(root.id, "No products");
    const [shopAll] = byIdPrefix(root.id, "Shop all");
    const [card] = byIdPrefix(root.id, "Product");
    const cache = async (result: unknown) => {
      const request = await computeResourceRequest(
        expectedProductsResource,
        new Map()
      );
      $resourcesCache.set(new Map([[getResourceKey(request), result]]));
    };
    const read = (selector: string[], name: string) =>
      $propValuesByInstanceSelector
        .get()
        .get(getInstanceKey(selector))
        ?.get(name);
    const outer = [root.id, "bodyId"];
    await cache({ ok: true, status: 200, statusText: "", data: productsBody });
    await vi.waitFor(() => {
      expect(read([collection.id, ...outer], "data")).toEqual(
        productsBody.data
      );
      productsBody.data.forEach((product, index) => {
        expect(
          read(
            [card.id, `${collection.id}[${index}]`, collection.id, ...outer],
            "href"
          )
        ).toBe(`/shop/${product.slug}`);
      });
      expect(read([empty.id, ...outer], "data-ws-show")).toBe(false);
      expect(read([shopAll.id, ...outer], "data-ws-show")).toBe(true);
    });
    await cache({ ok: true, status: 200, statusText: "", data: { data: [] } });
    await vi.waitFor(() => {
      expect(read([empty.id, ...outer], "data-ws-show")).toBe(true);
      expect(read([shopAll.id, ...outer], "data-ws-show")).toBe(false);
    });
  });
});

// OrganizeOS fork (the data-automatic plan's D7 and D8): with the catalog's
// :root bindings present, a block still brings its own binding, and its
// insert passes the panels' catalog guard.
describe("an insert with the catalog's :root bindings present", () => {
  const eventList = "@organizeos/site-components:EventList";
  const eventCard = "@organizeos/site-components:EventCard";
  const getRootBindings = async (resources: Resource[]) =>
    Promise.all(
      (await findCatalogResources(projectId, resources)).map(
        async ({ key, resource }): Promise<DataSource> => ({
          type: "resource",
          id: await getCatalogRootBindingId(projectId, key),
          scopeInstanceId: ROOT_INSTANCE_ID,
          name: resource.name,
          resourceId: resource.id,
        })
      )
    );
  const expectOwnBinding = (rootBindings: DataSource[], resourceId: string) => {
    const added = [...$dataSources.get().values()].filter(
      (dataSource) =>
        dataSource.type === "resource" &&
        rootBindings.some((binding) => binding.id === dataSource.id) === false
    );
    expect(added).toHaveLength(1);
    const [binding] = added;
    expect(binding).toMatchObject({ type: "resource", resourceId });
    expect(binding.scopeInstanceId).not.toBe(ROOT_INSTANCE_ID);
    expect(isOrganizeosCatalogResourceId(binding.id)).toBe(false);
    for (const rootBinding of rootBindings) {
      expect($dataSources.get().get(rootBinding.id)).toBe(rootBinding);
    }
    // the block reads its own binding, never a :root one
    const props = JSON.stringify([...$props.get().values()]);
    expect(props).toContain(encodeDataSourceVariable(binding.id));
    for (const rootBinding of rootBindings) {
      expect(props).not.toContain(encodeDataSourceVariable(rootBinding.id));
    }
  };

  test.each([
    ["a Signup Form", signupForm, forms.resourceId],
    ["an Event List", eventList, upcomingEvents.resourceId],
    ["an Event Card", eventCard, upcomingEvents.resourceId],
  ])(
    "%s with its catalog Resource present binds through its own binding; one undo removes the block and its binding",
    async (_label, block, resourceId) => {
      const rootBindings = await getRootBindings(withForms.resources);
      expect(rootBindings.length).toBeGreaterThanOrEqual(5);
      setProject({ resources: withForms.resources, dataSources: rootBindings });
      const before = getStores();
      const depth = undoDepth();

      expect(await insertOrganizeosBlock(block)).toBe(true);

      expect(toastError).not.toHaveBeenCalled();
      expectOwnBinding(rootBindings, resourceId);
      expect($resources.get()).toBe(before.resources);
      expect(undoDepth()).toBe(depth + 1);
      emitCommand("undo");
      expect(getStores()).toEqual(before);
    }
  );

  test("with Forms missing, the insert creates Forms; one undo removes the block, its binding and Forms", async () => {
    const rootBindings = await getRootBindings(withoutForms.resources);
    setProject({
      resources: withoutForms.resources,
      dataSources: rootBindings,
    });
    const before = getStores();

    expect(await insertOrganizeosBlock(signupForm)).toBe(true);

    expect(toastError).not.toHaveBeenCalled();
    expect($resources.get().get(forms.resourceId)).toEqual(
      expectedFormsResource
    );
    expectOwnBinding(rootBindings, forms.resourceId);
    emitCommand("undo");
    expect(getStores()).toEqual(before);
    expect($resources.get().has(forms.resourceId)).toBe(false);
  });
});

// Builder forms spec 5.1 and 5.3 (plan 2026-11-13-builder-forms-fork-p2,
// Task 8, P11, P12): with the site forms switch on, a forms insert creates
// its own site form first, then writes the block pointing at it and marked
// as a site form, then reloads the Forms Resource so the canvas has the form.
describe("a forms insert with the site forms switch on", () => {
  const card = "@organizeos/site-components:SignupFormCard";
  const contactCard = "@organizeos/site-components:ContactFormCard";
  const inline = "@organizeos/site-components:SignupFormInline";
  const formId = "51000000-0000-4000-8000-000000000001";
  const created = {
    ok: true,
    value: {
      id: formId,
      fields: [
        { name: "email", label: "Email", type: "email", required: true },
      ],
    },
  };
  const access = {
    ok: true,
    value: {
      orgName: "Riverside Tenants",
      canEditPrivate: true,
      smsAvailable: false,
    },
  };
  const rootProps = (root: { id: string }) =>
    Object.fromEntries(
      [...$props.get().values()]
        .filter((prop) => prop.instanceId === root.id)
        .map((prop) => [prop.name, prop])
    );
  const rootsOf = (component: string) =>
    [...$instances.get().values()].filter(
      (instance) => instance.component === component
    );
  const introText = () =>
    [...$instances.get().values()]
      .find((instance) => instance.label === "Intro")
      ?.children.flatMap((child) =>
        child.type === "text" ? [child.value] : []
      );

  beforeEach(() => {
    getFormsAccess.mockReset();
    createSiteForm.mockReset();
    vi.mocked(invalidateResource).mockClear();
    getFormsAccess.mockResolvedValue(access);
    createSiteForm.mockResolvedValue(created);
  });

  test("Email & SMS updates creates its form once, then marks the root, fills the org's name and reloads Forms", async () => {
    setProject(withForms, { siteFormsEnabled: true });

    expect(await insertOrganizeosBlock(card)).toBe(true);

    expect(getFormsAccess).toHaveBeenCalledWith(projectId);
    expect(createSiteForm).toHaveBeenCalledTimes(1);
    const [calledProject, body] = createSiteForm.mock.calls[0];
    expect(calledProject).toBe(projectId);
    expect(body).toEqual({
      kind: "contact-signup",
      title: "Home: Email & SMS updates",
      fields: [
        { key: "first_name", required: false },
        { key: "last_name", required: false },
        { key: "email", required: true },
      ],
      clientId: expect.stringMatching(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
      ),
    });
    const [root] = rootsOf(signupForm);
    expect(root.label).toBe("Email & SMS updates");
    expect(rootProps(root).record).toMatchObject({
      type: "string",
      value: formId,
    });
    expect(rootProps(root).siteForm).toMatchObject({
      type: "string",
      value: "contact-signup",
    });
    expect(introText()).toEqual(["News and actions from Riverside Tenants."]);
    expect(invalidateResource).toHaveBeenCalledWith(
      expect.objectContaining({ url: JSON.parse(formsResource.url) })
    );
    expect(toastError).not.toHaveBeenCalled();
  });

  test("Contact us creates a contact form", async () => {
    setProject(withForms, { siteFormsEnabled: true });
    expect(await insertOrganizeosBlock(contactCard)).toBe(true);
    expect(createSiteForm.mock.calls[0][1]).toMatchObject({
      kind: "contact-form",
      title: "Home: Contact us",
    });
    expect(rootProps(rootsOf(signupForm)[0]).siteForm).toMatchObject({
      value: "contact-form",
    });
  });

  test("the Email bar creates a contact-signup form with Email only, named Email bar", async () => {
    setProject(withForms, { siteFormsEnabled: true });
    expect(await insertOrganizeosBlock(inline)).toBe(true);
    expect(createSiteForm.mock.calls[0][1]).toMatchObject({
      kind: "contact-signup",
      title: "Home: Email bar",
      fields: [{ key: "email", required: false }],
    });
    expect(rootsOf(signupForm)[0].label).toBe("Email bar");
  });

  test("a lost F3 answer is retried once with the same clientId", async () => {
    setProject(withForms, { siteFormsEnabled: true });
    createSiteForm
      .mockResolvedValueOnce({ ok: false, error: "lost" })
      .mockResolvedValueOnce(created);
    expect(await insertOrganizeosBlock(card)).toBe(true);
    expect(createSiteForm).toHaveBeenCalledTimes(2);
    expect(createSiteForm.mock.calls[1][1].clientId).toBe(
      createSiteForm.mock.calls[0][1].clientId
    );
  });

  test("a failed create writes nothing and toasts", async () => {
    setProject(withForms, { siteFormsEnabled: true });
    const before = getStores();
    createSiteForm.mockResolvedValue({ ok: false, error: "forbidden" });
    expect(await insertOrganizeosBlock(card)).toBe(false);
    expect(getStores()).toEqual(before);
    expect(toastError).toHaveBeenCalledWith(
      "Couldn't create the form. Try again."
    );
    expect(invalidateResource).not.toHaveBeenCalled();
  });

  test.each([
    ["a failed F0", { ok: false, error: "unavailable" }],
    ["a blank name", { ...access, value: { ...access.value, orgName: " " } }],
  ])(
    "%s keeps 'News and actions from us.' and still creates the form",
    async (_case, answer) => {
      setProject(withForms, { siteFormsEnabled: true });
      getFormsAccess.mockResolvedValue(answer);
      expect(await insertOrganizeosBlock(card)).toBe(true);
      expect(introText()).toEqual(["News and actions from us."]);
      expect(createSiteForm).toHaveBeenCalledTimes(1);
    }
  );

  test("a locally refused insert calls no F3", async () => {
    // the project's link to its data was removed: no Events Resource
    setProject({ resources: [], dataSources: [] }, { siteFormsEnabled: true });
    expect(await insertOrganizeosBlock(card)).toBe(false);
    // the org denied the blocks
    setProject(withForms, { siteFormsEnabled: true, blocksEnabled: false });
    expect(await insertOrganizeosBlock(card)).toBe(false);
    expect(createSiteForm).not.toHaveBeenCalled();
  });

  // final review M5: every local check runs before F3 (P11)
  test("no place to insert, or preset ids that fail, call no F3", async () => {
    setProject(withForms, { siteFormsEnabled: true });
    vi.mocked(findClosestInsertable).mockReturnValueOnce(undefined);
    expect(await insertOrganizeosBlock(card)).toBe(false);
    setProject(withForms, { siteFormsEnabled: true });
    const digest = vi
      .spyOn(crypto.subtle, "digest")
      .mockRejectedValueOnce(new Error("no digest"));
    try {
      expect(await insertOrganizeosBlock(card)).toBe(false);
    } finally {
      digest.mockRestore();
    }
    expect(createSiteForm).not.toHaveBeenCalled();
  });

  // final review M6: a selection changed while F3 answers moves nothing
  test("the block goes where it had its place before F3, whatever is selected when F3 answers", async () => {
    setProject(withForms, { siteFormsEnabled: true });
    const data = renderData(
      <$.Body ws:id="bodyId">
        <$.Box ws:id="firstBox"></$.Box>
        <$.Box ws:id="secondBox"></$.Box>
      </$.Body>
    );
    $instances.set(data.instances);
    selectInstance(["firstBox", "bodyId"]);
    createSiteForm.mockImplementation(async () => {
      selectInstance(["secondBox", "bodyId"]);
      return created;
    });
    expect(await insertOrganizeosBlock(card)).toBe(true);
    const [root] = rootsOf(signupForm);
    const parentOf = (id: string) =>
      [...$instances.get().values()].find((instance) =>
        instance.children.some((child) => child.value === id)
      )?.id;
    expect(parentOf(root.id)).toBe("firstBox");
  });

  // fork PR 3 (plan 2026-11-15-builder-forms-fork-p3, Task 5, P1 to P3)
  describe("Member signup", () => {
    const joinCard = "@organizeos/site-components:JoinForm";

    test("creates a membership form once, with F0 asked at the same time, then marks the root and reloads Forms", async () => {
      setProject(withForms, { siteFormsEnabled: true });
      // F0 answers only once F3 is asked: in parallel, or never
      let releaseAccess = () => {};
      const asked = new Promise<void>((resolve) => {
        releaseAccess = resolve;
      });
      getFormsAccess.mockImplementation(async () => {
        await asked;
        return access;
      });
      createSiteForm.mockImplementation(async () => {
        releaseAccess();
        return created;
      });

      expect(await insertOrganizeosBlock(joinCard)).toBe(true);

      expect(getFormsAccess).toHaveBeenCalledTimes(1);
      expect(createSiteForm).toHaveBeenCalledTimes(1);
      const [calledProject, body] = createSiteForm.mock.calls[0];
      expect(calledProject).toBe(projectId);
      expect(body).toEqual({
        kind: "membership",
        title: "Home: Member signup",
        fields: [
          { key: "name", required: true },
          { key: "email", required: true },
        ],
        clientId: expect.stringMatching(
          /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
        ),
      });
      expect(JSON.stringify(body)).not.toContain("password");
      const [root] = rootsOf(joinCard);
      expect(root.label).toBe("Member signup");
      expect(rootProps(root).record).toMatchObject({
        type: "string",
        value: formId,
      });
      expect(rootProps(root).siteForm).toMatchObject({
        type: "string",
        value: "membership",
      });
      expect(introText()).toEqual(["Join Riverside Tenants."]);
      expect(invalidateResource).toHaveBeenCalledWith(
        expect.objectContaining({ url: JSON.parse(formsResource.url) })
      );
      // the root reads the Forms catalog through its own binding
      expect(rootProps(root).data).toMatchObject({ type: "expression" });
      // no Field, and no prop, is keyed password: the Password Field is
      // its own component
      expect(
        [...$props.get().values()].some(
          (prop) => prop.type === "string" && prop.value === "password"
        )
      ).toBe(false);
      expect(toastError).not.toHaveBeenCalled();
    });

    test("a failed F0 keeps 'Join us.'", async () => {
      setProject(withForms, { siteFormsEnabled: true });
      getFormsAccess.mockResolvedValue({ ok: false, error: "unavailable" });
      expect(await insertOrganizeosBlock(joinCard)).toBe(true);
      expect(introText()).toEqual(["Join us."]);
    });

    test("a lost F3 answer is retried once with the same clientId", async () => {
      setProject(withForms, { siteFormsEnabled: true });
      createSiteForm
        .mockResolvedValueOnce({ ok: false, error: "lost" })
        .mockResolvedValueOnce(created);
      expect(await insertOrganizeosBlock(joinCard)).toBe(true);
      expect(createSiteForm).toHaveBeenCalledTimes(2);
      expect(createSiteForm.mock.calls[1][1].clientId).toBe(
        createSiteForm.mock.calls[0][1].clientId
      );
    });

    test("a failed create writes nothing and toasts", async () => {
      setProject(withForms, { siteFormsEnabled: true });
      const before = getStores();
      createSiteForm.mockResolvedValue({ ok: false, error: "forbidden" });
      expect(await insertOrganizeosBlock(joinCard)).toBe(false);
      expect(getStores()).toEqual(before);
      expect(toastError).toHaveBeenCalledWith(
        "Couldn't create the form. Try again."
      );
    });

    test("a locally refused insert calls no F3", async () => {
      setProject(
        { resources: [], dataSources: [] },
        { siteFormsEnabled: true }
      );
      expect(await insertOrganizeosBlock(joinCard)).toBe(false);
      expect(createSiteForm).not.toHaveBeenCalled();
    });

    test("with the switch off, it is refused, calling nothing", async () => {
      setProject(withForms);
      const before = getStores();
      expect(await insertOrganizeosBlock(joinCard)).toBe(false);
      expect(getStores()).toEqual(before);
      expect(getFormsAccess).not.toHaveBeenCalled();
      expect(createSiteForm).not.toHaveBeenCalled();
    });
  });

  test("with the switch off, a card is refused and the Email bar inserts as today, creating nothing", async () => {
    setProject(withForms);
    expect(await insertOrganizeosBlock(card)).toBe(false);
    expect(await insertOrganizeosBlock(contactCard)).toBe(false);
    expect(await insertOrganizeosBlock(inline)).toBe(true);
    expect(getFormsAccess).not.toHaveBeenCalled();
    expect(createSiteForm).not.toHaveBeenCalled();
    expect(rootProps(rootsOf(signupForm)[0])).not.toHaveProperty("siteForm");
  });

  test("the card keeps its 44px inputs in a project whose OS Input token already exists", async () => {
    setProject(withForms, { siteFormsEnabled: true });
    expect(await insertOrganizeosBlock(signupForm)).toBe(true);
    selectInstance(["bodyId"]);
    expect(await insertOrganizeosBlock(card)).toBe(true);
    const inputs = [...$instances.get().values()].filter(
      (instance) =>
        instance.component === "@organizeos/site-components:FieldInput"
    );
    const minHeights = inputs.map((input) => {
      const selection = $styleSourceSelections.get().get(input.id);
      return [...$styles.get().values()].some(
        (decl) =>
          selection?.values.includes(decl.styleSourceId) === true &&
          decl.property === "minHeight"
      );
    });
    // the stacked form's two inputs have none; the card's three do
    expect(minHeights.filter(Boolean)).toHaveLength(3);
  });
});

// builder donations spec 7.1 to 7.3; plan F1, task 6 (F-D7, F-D8, F-D17)
describe("the inserted Giving blocks", () => {
  const donationForm = "@organizeos/site-components:DonationForm";
  const goalProgress = "@organizeos/site-components:GoalProgress";
  const rootsOf = (component: string) =>
    [...$instances.get().values()].filter(
      (instance) => instance.component === component
    );

  test("Goal Progress binds the Fundraisers catalog at its root, and rewrites no Resource", async () => {
    const { fundraisers } = await getOrganizeosPresetIds(projectId);
    setProject(withForms);
    const before = [...$resources.get().values()];

    expect(await insertOrganizeosBlock(goalProgress)).toBe(true);

    const [root, ...others] = rootsOf(goalProgress);
    expect(others).toEqual([]);
    expect(getResourceBindings()).toEqual([
      {
        type: "resource",
        id: expect.any(String),
        scopeInstanceId: root.id,
        name: "OrganizeOS Fundraisers",
        resourceId: fundraisers.resourceId,
      },
    ]);
    const [binding] = getResourceBindings();
    expect(getInstanceProps(root.id, "data")).toEqual([
      expect.objectContaining({
        type: "expression",
        value: `${encodeDataSourceVariable(binding.id)}.data`,
      }),
    ]);
    expect([...$resources.get().values()]).toEqual(before);
  });

  test("no Fundraisers Resource refuses Goal Progress, writing nothing", async () => {
    const { fundraisers } = await getOrganizeosPresetIds(projectId);
    setProject({
      resources: provisioned.resources.filter(
        (resource) => resource.id !== fundraisers.resourceId
      ),
      dataSources: [],
    });
    const before = getStores();

    expect(await insertOrganizeosBlock(goalProgress)).toBe(false);

    expectNothingWritten(before);
  });

  test("a Donation Form is inserted with the site's org and the platform's origin, and no binding", async () => {
    setProject(withForms, { platformUrl: "https://app.example.org/" });

    expect(await insertOrganizeosBlock(donationForm)).toBe(true);

    const [root] = rootsOf(donationForm);
    expect(getInstanceProps(root.id, "organizationId")).toEqual([
      expect.objectContaining({ type: "string", value: "org-1" }),
    ]);
    expect(getInstanceProps(root.id, "platformOrigin")).toEqual([
      expect.objectContaining({
        type: "string",
        value: "https://app.example.org",
      }),
    ]);
    expect(getResourceBindings()).toEqual([]);
  });

  test("a platform URL that does not parse refuses a Donation Form, writing nothing", async () => {
    setProject(withForms, { platformUrl: "not a url" });
    const before = getStores();

    expect(await insertOrganizeosBlock(donationForm)).toBe(false);

    expectNothingWritten(before);
  });

  test.each([
    ["DonationForm", donationForm],
    ["GoalProgress", goalProgress],
  ])(
    "without the Giving blocks switch, %s is refused, writing nothing",
    async (_name, component) => {
      setProject(withForms, { givingBlocksEnabled: false });
      const before = getStores();

      expect(await insertOrganizeosBlock(component)).toBe(false);

      expectNothingWritten(before);
    }
  );
});
