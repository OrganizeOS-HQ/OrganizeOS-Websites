// OrganizeOS fork: the payload filter of the agent's writes (spec 13.3; plan
// task 5 and amendments B5 to B8, B10, B11). Whatever runtime operation ran
// and however its input was built, its payload is applied to a copy of the
// build and every record it touched is judged, after against before, before
// anything is committed. It does not depend on which tool called it: a tool
// added later, or an upstream operation that starts writing more after a
// merge, meets the same rules. An allowlist: a namespace, record, key or
// change it does not recognise is refused.
import deepEqual from "fast-deep-equal/es6";
import {
  builderPatchSchema,
  type BuilderNamespace,
  type BuilderPatchChange,
} from "@webstudio-is/project-build/contracts";
import {
  parseData,
  parseInstanceData,
  parsePages,
  parseStyles,
  parseStyleSourceSelections,
  serializeData,
  serializePages,
  serializeStyles,
  serializeStyleSourceSelections,
} from "@webstudio-is/project-build/persistence";
import {
  createPageRootInstance,
  isOrganizeosCatalogResourceId,
} from "@webstudio-is/project-build/runtime";
import {
  applyBuilderPatchTransactions,
  type BuilderState,
} from "@webstudio-is/project-build/state";
import {
  getPagePath,
  getStyleDeclKey,
  ROOT_INSTANCE_ID,
  type Instance,
  type Instances,
  type Page,
  type Pages,
  type Prop,
  type Props,
  type StyleDecl,
  type StyleSource,
} from "@webstudio-is/sdk";
import {
  AGENT_IMAGE_ASSET_PROPS,
  AGENT_MAX_NEW_TOKENS,
  AGENT_PLAIN_PROP_TYPES,
  AGENT_STYLE_STATES,
  IMAGE_HOLDER,
  attributeAllowed,
  attributeValueAllowed,
  definedKeys,
  detailOf,
  holderOf,
  holdsCode,
  holdsData,
  hrefAllowed,
  isInsertableInstance,
  isStaticExpressionText,
  AGENT_CHILDLESS_HOLDERS,
  pagePathAllowed,
  textReplaceable,
  tokenNameAllowed,
  type AgentRefusal,
} from "./organizeos-agent-rules.server";
import {
  styleDeclarationAllowed,
  tokenAttachable,
} from "./organizeos-agent-styles.server";

export type AgentWriteTool =
  | "website_create_page"
  | "website_update_page"
  | "website_insert_html"
  | "website_set_text"
  | "website_set_attributes"
  | "website_set_styles"
  | "website_move_element"
  | "website_duplicate_element"
  | "website_delete_element"
  | "website_restore_snapshot"
  | "website_attach_token";

/**
 * website_attach_token's own rule (token reuse plan, A1-4 and the review of
 * "Detach, narrowed", D3): the one token, the named elements, attach or
 * detach, and for a detach which elements an agent may take which token off.
 */
export type AgentAttachOption = {
  tokenId: string;
  targetIds: ReadonlySet<string>;
  detach: boolean;
  /**
   * For a detach: each element id that qualifies, with "any" token (the AI
   * tools added the element since a person last changed the draft) or the
   * token ids the AI tools put on it since then. Absent: nothing qualifies.
   */
  detachable?: ReadonlyMap<string, "any" | ReadonlySet<string>>;
};

/** A snapshot's six columns, as stored (the build's own serialized text). */
export type AgentSnapshotContent = {
  pages: string;
  instances: string;
  props: string;
  styles: string;
  styleSources: string;
  styleSourceSelections: string;
};

export const AGENT_WRITABLE_NAMESPACES = [
  "pages",
  "instances",
  "props",
  "styles",
  "styleSources",
  "styleSourceSelections",
] as const satisfies readonly BuilderNamespace[];

type WritableNamespace = (typeof AGENT_WRITABLE_NAMESPACES)[number];

const writable: ReadonlySet<string> = new Set(AGENT_WRITABLE_NAMESPACES);

type Refused = { ok: false; refusal: AgentRefusal };
type Answer = { ok: true; after: BuilderState } | Refused;

class Refusal extends Error {
  readonly refusal: AgentRefusal;
  constructor(refusal: AgentRefusal) {
    super(refusal.reason);
    this.refusal = refusal;
  }
}

/** Ends the check with this refusal; caught once, in filterAgentPayload. */
const refuse = (reason: AgentRefusal["reason"], detail?: string): never => {
  const safe = detail === undefined ? undefined : detailOf(detail);
  throw new Refusal(safe === undefined ? { reason } : { reason, detail: safe });
};

const notAllowed = (detail: string): never =>
  refuse("change_not_allowed", detail);

/** Deep, undefined-valued keys dropped: a patch may leave `key: undefined`. */
const normalized = (value: unknown): unknown => {
  if (value instanceof Map) {
    return new Map(
      Array.from(value, ([key, item]) => [key, normalized(item)] as const)
    );
  }
  if (Array.isArray(value)) {
    return value.map(normalized);
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => item !== undefined)
        .map(([key, item]) => [key, normalized(item)])
    );
  }
  return value;
};

const same = (left: unknown, right: unknown) =>
  left === right || deepEqual(normalized(left), normalized(right));

const keysWithin = (record: object, allowed: readonly string[]) =>
  definedKeys(record).every((key) => allowed.includes(key));

/** Each key of two maps, with its value before and after, where they differ. */
const changedEntries = <Value>(
  before: ReadonlyMap<string, Value> | undefined,
  after: ReadonlyMap<string, Value> | undefined
) => {
  const entries: Array<{ key: string; before?: Value; after?: Value }> = [];
  const keys = new Set([...(before?.keys() ?? []), ...(after?.keys() ?? [])]);
  for (const key of keys) {
    const left = before?.get(key);
    const right = after?.get(key);
    if (same(left, right) === false) {
      entries.push({ key, before: left, after: right });
    }
  }
  return entries;
};

// --- the restore exemption (rule 2) ----------------------------------------

const restoreSerializers: Record<
  WritableNamespace,
  { serialize: (value: never) => string; parse: (text: string) => unknown }
> = {
  pages: { serialize: serializePages, parse: parsePages },
  instances: { serialize: serializeData, parse: parseInstanceData },
  props: { serialize: serializeData, parse: parseData },
  styles: { serialize: serializeStyles, parse: parseStyles },
  styleSources: { serialize: serializeData, parse: parseData },
  styleSourceSelections: {
    serialize: serializeStyleSourceSelections,
    parse: parseStyleSourceSelections,
  },
};

/** Returns the snapshot's six namespaces, parsed: the state the restore makes. */
const checkRestore = (
  payload: readonly BuilderPatchChange[],
  restoreFrom: AgentSnapshotContent | undefined
): Partial<BuilderState> => {
  if (restoreFrom === undefined || payload.length !== 6) {
    notAllowed("restore");
  }
  const restored: Record<string, unknown> = {};
  const seen = new Set<string>();
  for (const change of payload) {
    const namespace = change.namespace as WritableNamespace;
    const patch = change.patches[0];
    if (
      seen.has(namespace) ||
      change.patches.length !== 1 ||
      patch.op !== "replace" ||
      patch.path.length !== 0
    ) {
      notAllowed("restore");
    }
    seen.add(namespace);
    const { serialize, parse } = restoreSerializers[namespace];
    try {
      const stored = parse(restoreFrom![namespace]);
      const value = (patch as { value: unknown }).value;
      const keysMatch =
        namespace === "pages" ||
        (value instanceof Map &&
          stored instanceof Map &&
          same([...value.keys()], [...stored.keys()]));
      // Equal in full, not only once serialized: a key the serializer
      // would drop must not ride along in the committed value.
      if (
        keysMatch === false ||
        serialize(value as never) !== serialize(stored as never) ||
        same(value, stored) === false
      ) {
        notAllowed("restore");
      }
      restored[namespace] = stored;
    } catch (error) {
      if (error instanceof Refusal) {
        throw error;
      }
      notAllowed("restore");
    }
  }
  return restored as Partial<BuilderState>;
};

// --- pages (rule 7) ---------------------------------------------------------

const PAGE_KEYS = ["id", "name", "path", "title", "rootInstanceId", "meta"];
const PAGE_NAME = /^[^\u0000-\u001f\u007f]{1,100}$/;
const PATTERN_PATH = /[:*?]/;

const pageWithout = (page: Page, keys: readonly string[]) =>
  Object.fromEntries(
    Object.entries(page).filter(([key]) => keys.includes(key) === false)
  );
const metaWithout = (page: Page) =>
  Object.fromEntries(
    Object.entries(page.meta ?? {}).filter(([key]) => key !== "description")
  );

const checkFullPath = (pageId: string, page: Page, pages: Pages) => {
  if (
    pagePathAllowed(page.path) === false ||
    pagePathAllowed(getPagePath(pageId, pages)) === false
  ) {
    refuse("path_not_allowed");
  }
};

/** Returns the root instance id of a page website_create_page added. */
const checkPages = (
  tool: AgentWriteTool,
  before: Pages,
  after: Pages
): string | undefined => {
  if (same(before, after)) {
    return;
  }
  const topKeys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const key of topKeys) {
    if (
      key !== "pages" &&
      key !== "folders" &&
      same(before[key as keyof Pages], after[key as keyof Pages]) === false
    ) {
      notAllowed("pages");
    }
  }
  const pageChanges = changedEntries(before.pages, after.pages);
  const folderChanges = changedEntries(before.folders, after.folders);
  if (pageChanges.some((entry) => entry.after === undefined)) {
    notAllowed("pages");
  }

  if (tool === "website_create_page") {
    const [added, ...others] = pageChanges;
    if (
      added === undefined ||
      others.length > 0 ||
      added.before !== undefined
    ) {
      notAllowed("pages");
    }
    const page = added.after!;
    const meta = normalized(page.meta ?? {}) as Record<string, unknown>;
    if (
      page.id !== added.key ||
      keysWithin(page, PAGE_KEYS) === false ||
      typeof page.name !== "string" ||
      PAGE_NAME.test(page.name) === false ||
      typeof page.rootInstanceId !== "string" ||
      typeof page.meta !== "object" ||
      keysWithin(meta, ["description"]) === false ||
      isStaticExpressionText(page.title) === false ||
      (meta.description !== undefined &&
        isStaticExpressionText(meta.description as string) === false)
    ) {
      notAllowed("pages");
    }
    // exactly one folder gains the page, once
    const [folder, ...otherFolders] = folderChanges;
    if (
      folder === undefined ||
      otherFolders.length > 0 ||
      folder.before === undefined ||
      folder.after === undefined ||
      same(
        { ...folder.before, children: [] },
        { ...folder.after, children: [] }
      ) === false ||
      folder.after.children.filter((id) => id === page.id).length !== 1 ||
      same(
        folder.after.children.filter((id) => id !== page.id),
        folder.before.children
      ) === false
    ) {
      notAllowed("pages");
    }
    checkFullPath(page.id, page, after);
    return page.rootInstanceId;
  }

  if (tool === "website_update_page") {
    if (folderChanges.length > 0 || pageChanges.length !== 1) {
      notAllowed("pages");
    }
    const [{ key, before: old, after: next }] = pageChanges;
    if (old === undefined || next === undefined) {
      return notAllowed("pages");
    }
    const fields = ["name", "path", "title", "meta"];
    if (
      same(pageWithout(old, fields), pageWithout(next, fields)) === false ||
      same(metaWithout(old), metaWithout(next)) === false
    ) {
      notAllowed("pages");
    }
    if (
      old.name !== next.name &&
      (typeof next.name !== "string" || PAGE_NAME.test(next.name) === false)
    ) {
      notAllowed("pages");
    }
    // plan amendment B7: a bound title, description or path stays a person's
    if (
      old.title !== next.title &&
      (isStaticExpressionText(old.title) === false ||
        isStaticExpressionText(next.title) === false)
    ) {
      notAllowed("pages");
    }
    const oldDescription = old.meta?.description;
    const nextDescription = next.meta?.description;
    if (
      oldDescription !== nextDescription &&
      ((oldDescription !== undefined &&
        isStaticExpressionText(oldDescription) === false) ||
        isStaticExpressionText(nextDescription) === false)
    ) {
      notAllowed("pages");
    }
    if (old.path !== next.path) {
      if (key === before.homePageId) {
        refuse("path_not_allowed");
      }
      if (PATTERN_PATH.test(old.path)) {
        notAllowed("pages");
      }
      checkFullPath(key, next, after);
    }
    return;
  }

  return notAllowed("pages");
};

// --- instances (rules 8 to 10) ----------------------------------------------

const referenceCounts = (instances: Instances | undefined) => {
  const counts = new Map<string, number>();
  const parents = new Map<string, Set<string>>();
  for (const instance of instances?.values() ?? []) {
    for (const child of instance.children) {
      if (child.type === "id") {
        counts.set(child.value, (counts.get(child.value) ?? 0) + 1);
        const set = parents.get(child.value) ?? new Set();
        set.add(instance.id);
        parents.set(child.value, set);
      }
    }
  }
  return { counts, parents };
};

/** Whether any instance of the subtree under rootId matches. */
const subtreeHas = (
  rootId: string,
  instances: Instances,
  matches: (instance: Instance) => boolean
) => {
  const stack = [rootId];
  const visited = new Set<string>();
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (visited.has(id)) {
      continue;
    }
    visited.add(id);
    const instance = instances.get(id);
    if (instance === undefined) {
      continue;
    }
    if (matches(instance)) {
      return true;
    }
    for (const child of instance.children) {
      if (child.type === "id") {
        stack.push(child.value);
      }
    }
  }
  return false;
};

/**
 * The instances reachable from the page roots, walked depth first with an
 * explicit stack; a child already on the current path is a cycle.
 */
const reachableFromRoots = (instances: Instances, roots: Iterable<string>) => {
  const reachable = new Set<string>();
  const onPath = new Set<string>();
  for (const root of roots) {
    if (reachable.has(root) || instances.has(root) === false) {
      continue;
    }
    const stack: Array<{ id: string; leaving: boolean }> = [
      { id: root, leaving: false },
    ];
    while (stack.length > 0) {
      const { id, leaving } = stack.pop()!;
      if (leaving) {
        onPath.delete(id);
        continue;
      }
      if (onPath.has(id)) {
        notAllowed("instances");
      }
      if (reachable.has(id)) {
        continue;
      }
      reachable.add(id);
      onPath.add(id);
      stack.push({ id, leaving: true });
      const instance = instances.get(id);
      for (const child of instance?.children ?? []) {
        if (child.type === "id") {
          if (onPath.has(child.value)) {
            notAllowed("instances");
          }
          stack.push({ id: child.value, leaving: false });
        }
      }
    }
  }
  return reachable;
};

const withoutChildren = (instance: Instance) => {
  const { children: _children, ...rest } = instance;
  return rest;
};

const nonIdChildren = (instance: Instance) =>
  instance.children.filter((child) => child.type !== "id");

const checkInstances = ({
  tool,
  before,
  after,
  createdRootId,
  textTargetId,
}: {
  tool: AgentWriteTool;
  before: BuilderState;
  after: BuilderState;
  createdRootId: string | undefined;
  textTargetId: string | undefined;
}) => {
  const beforeInstances = before.instances ?? new Map();
  const afterInstances = after.instances ?? new Map();
  const pageRoots = new Set(
    [...(before.pages?.pages.values() ?? [])].map((page) => page.rootInstanceId)
  );
  const afterPageRoots = new Set(
    [...(after.pages?.pages.values() ?? [])].map((page) => page.rootInstanceId)
  );
  const created = new Set<string>();
  const removed = new Set<string>();
  const changed: Array<{ before: Instance; after: Instance }> = [];

  for (const entry of changedEntries(beforeInstances, afterInstances)) {
    const next = entry.after;
    const old = entry.before;
    if (next !== undefined && next.id !== entry.key) {
      notAllowed("instances");
    }
    if (old === undefined) {
      // rule 8: a new instance passes the insert allowlist
      if (tool === "website_create_page" && entry.key === createdRootId) {
        if (same(next, createPageRootInstance(entry.key)) === false) {
          refuse("tag_not_allowed", holderOf(next!) ?? next!.component);
        }
      } else if (
        entry.key === ROOT_INSTANCE_ID ||
        isInsertableInstance(next!) === false
      ) {
        refuse("tag_not_allowed", holderOf(next!) ?? next!.component);
      }
      created.add(entry.key);
    } else if (next === undefined) {
      // rule 9: a removed instance holds no data and is no page's root
      if (pageRoots.has(entry.key)) {
        notAllowed("instances");
      }
      if (holdsData(old, before)) {
        refuse("element_holds_data");
      }
      removed.add(entry.key);
    } else {
      changed.push({ before: old, after: next });
    }
  }
  if (createdRootId !== undefined && created.has(createdRootId) === false) {
    notAllowed("instances");
  }

  // rule 10: a changed instance changes only its children, as allowed
  for (const { before: old, after: next } of changed) {
    if (same(withoutChildren(old), withoutChildren(next)) === false) {
      notAllowed("instances");
    }
    if (tool === "website_set_text" && old.id === textTargetId) {
      if (old.children.some((child) => child.type !== "text")) {
        refuse("element_has_children");
      }
      if (textReplaceable(old) === false) {
        refuse("element_not_editable");
      }
      const [only, ...more] = next.children;
      if (
        only === undefined ||
        more.length > 0 ||
        only.type !== "text" ||
        typeof only.value !== "string" ||
        keysWithin(only, ["type", "value"]) === false
      ) {
        notAllowed("instances");
      }
      continue;
    }
    if (same(nonIdChildren(old), nonIdChildren(next)) === false) {
      notAllowed("instances");
    }
  }

  // An element gains a child only where one renders and stays inert: a page
  // root, or an insertable element that is not void or an image and holds
  // no code and no data (so nothing lands in an embed, a form, a block, a
  // collection or bound text).
  for (const [id, instance] of afterInstances) {
    const old = beforeInstances.get(id);
    const oldIds = new Set(
      (old?.children ?? []).flatMap((child: Instance["children"][number]) =>
        child.type === "id" ? [child.value] : []
      )
    );
    const gains = instance.children.some(
      (child: Instance["children"][number]) =>
        child.type === "id" && oldIds.has(child.value) === false
    );
    if (gains === false || afterPageRoots.has(id)) {
      continue;
    }
    if (holdsData(instance, after)) {
      refuse("element_holds_data");
    }
    if (holdsCode(instance)) {
      refuse("element_holds_code");
    }
    if (
      isInsertableInstance(instance) === false ||
      AGENT_CHILDLESS_HOLDERS.has(holderOf(instance)!)
    ) {
      refuse("element_not_editable");
    }
  }

  // Every id a child names exists; no existing element gains a second
  // reference or loses its last one while it stays; a moved subtree holds no
  // code (plan amendment B10) and no data.
  const beforeRefs = referenceCounts(beforeInstances);
  const afterRefs = referenceCounts(afterInstances);
  for (const [id] of afterRefs.counts) {
    if (afterInstances.has(id) === false) {
      notAllowed("instances");
    }
  }
  for (const id of afterInstances.keys()) {
    if (created.has(id)) {
      if ((afterRefs.counts.get(id) ?? 0) > 1) {
        notAllowed("instances");
      }
      continue;
    }
    const beforeCount = beforeRefs.counts.get(id) ?? 0;
    const afterCount = afterRefs.counts.get(id) ?? 0;
    if (afterCount > beforeCount || (beforeCount > 0 && afterCount === 0)) {
      notAllowed("instances");
    }
    const beforeParents = beforeRefs.parents.get(id) ?? new Set();
    const afterParents = afterRefs.parents.get(id) ?? new Set();
    if (same([...beforeParents].sort(), [...afterParents].sort()) === false) {
      if (subtreeHas(id, beforeInstances, holdsCode)) {
        refuse("element_holds_code");
      }
      if (
        subtreeHas(id, beforeInstances, (instance) =>
          holdsData(instance, before)
        )
      ) {
        refuse("element_holds_data");
      }
    }
  }

  // Everything added hangs off a page, and nothing loops.
  const reachable = reachableFromRoots(afterInstances, afterPageRoots);
  for (const id of created) {
    if (reachable.has(id) === false) {
      notAllowed("instances");
    }
  }
  return { created, removed };
};

// --- props (rules 11 and 12) ------------------------------------------------

const PROP_KEYS = ["id", "instanceId", "name", "type", "value", "required"];

/**
 * Under website_duplicate_element: each copy, mapped to the instance it
 * copies, by walking the source subtree (before) and the one copy root
 * (after) in step.
 */
const duplicateCopies = ({
  before,
  after,
  created,
  sourceId,
}: {
  before: BuilderState;
  after: BuilderState;
  created: ReadonlySet<string>;
  sourceId: string | undefined;
}) => {
  const copies = new Map<string, string>();
  const beforeInstances = before.instances ?? new Map();
  const afterInstances = after.instances ?? new Map();
  if (sourceId === undefined || beforeInstances.has(sourceId) === false) {
    return copies;
  }
  const childIds = (instance: Instance | undefined) =>
    (instance?.children ?? []).flatMap((child) =>
      child.type === "id" ? [child.value] : []
    );
  const createdChildren = new Set(
    [...created].flatMap((id) => childIds(afterInstances.get(id)))
  );
  const roots = [...created].filter((id) => createdChildren.has(id) === false);
  if (roots.length !== 1) {
    return copies;
  }
  const stack: Array<[string, string]> = [[roots[0], sourceId]];
  while (stack.length > 0) {
    const [copyId, originalId] = stack.pop()!;
    if (copies.has(copyId) || created.has(copyId) === false) {
      continue;
    }
    copies.set(copyId, originalId);
    const copyChildren = childIds(afterInstances.get(copyId));
    const originalChildren = childIds(beforeInstances.get(originalId));
    if (copyChildren.length === originalChildren.length) {
      copyChildren.forEach((child, index) =>
        stack.push([child, originalChildren[index]])
      );
    }
  }
  return copies;
};

const propsByInstance = (props: Props | undefined) => {
  const index = new Map<string, Prop[]>();
  for (const prop of props?.values() ?? []) {
    const list = index.get(prop.instanceId) ?? [];
    list.push(prop);
    index.set(prop.instanceId, list);
  }
  return index;
};

const checkProps = ({
  tool,
  before,
  after,
  imageAssetIds,
  created,
  duplicateSourceId,
}: {
  tool: AgentWriteTool;
  before: BuilderState;
  after: BuilderState;
  imageAssetIds: ReadonlySet<string>;
  created: ReadonlySet<string>;
  duplicateSourceId: string | undefined;
}) => {
  const afterInstances = after.instances ?? new Map();
  const afterByInstance = propsByInstance(after.props);
  const propOf = (instanceId: string, name: string) =>
    afterByInstance.get(instanceId)?.filter((prop) => prop.name === name) ?? [];
  const idValueCounts = new Map<string, number>();
  for (const prop of after.props?.values() ?? []) {
    if (prop.name === "id" && typeof prop.value === "string") {
      idValueCounts.set(prop.value, (idValueCounts.get(prop.value) ?? 0) + 1);
    }
  }
  const copies =
    tool === "website_duplicate_element"
      ? duplicateCopies({ before, after, created, sourceId: duplicateSourceId })
      : new Map<string, string>();
  const beforeByInstance = propsByInstance(before.props);
  const linkHolders = new Set<string>();

  for (const entry of changedEntries(before.props, after.props)) {
    const old = entry.before;
    const next = entry.after;
    if (next === undefined) {
      // rule 12: a removed prop
      if (afterInstances.has(old!.instanceId) === false) {
        continue;
      }
      if (AGENT_PLAIN_PROP_TYPES.has(old!.type) === false) {
        refuse("element_holds_data");
      }
      if (
        isInsertableInstance(afterInstances.get(old!.instanceId)!) === false
      ) {
        refuse("element_not_editable");
      }
      // an insert writes its own new elements only
      if (tool === "website_insert_html") {
        refuse("element_not_editable");
      }
      if (old!.name === "rel" || old!.name === "target") {
        linkHolders.add(old!.instanceId);
      }
      continue;
    }
    // rule 11: a prop added or changed
    if (
      next.id !== entry.key ||
      keysWithin(next, PROP_KEYS) === false ||
      (next.required !== undefined && typeof next.required !== "boolean") ||
      (old !== undefined &&
        (old.instanceId !== next.instanceId || old.name !== next.name))
    ) {
      notAllowed("props");
    }
    if (old !== undefined && AGENT_PLAIN_PROP_TYPES.has(old.type) === false) {
      refuse("element_holds_data");
    }
    const holderInstance = afterInstances.get(next.instanceId);
    if (
      holderInstance === undefined ||
      isInsertableInstance(holderInstance) === false
    ) {
      refuse("element_not_editable");
    }
    // an insert writes its own new elements only
    if (
      tool === "website_insert_html" &&
      created.has(next.instanceId) === false
    ) {
      refuse("element_not_editable");
    }
    const holder = holderOf(holderInstance!)!;
    if (attributeAllowed(holder, next.name) === false) {
      if (next.name === "srcset") {
        refuse("image_source_not_allowed");
      }
      refuse("attribute_not_allowed", next.name);
    }
    // one prop per name: the generator keeps the last of two
    if (propOf(next.instanceId, next.name).length > 1) {
      refuse("attribute_not_allowed", next.name);
    }
    if (next.name === "class") {
      // A class could hook an element into a person's own script or
      // stylesheet: no tool writes one. A duplicate may carry the class its
      // original has, byte for byte.
      const original = copies.get(next.instanceId);
      const originalClass =
        original === undefined
          ? undefined
          : beforeByInstance
              .get(original)
              ?.find((prop) => prop.name === "class");
      if (
        old !== undefined ||
        originalClass === undefined ||
        originalClass.type !== next.type ||
        originalClass.value !== next.value
      ) {
        refuse("attribute_not_allowed", "class");
      }
      continue;
    }
    if (next.type === "asset") {
      // spec 13.1 and plan amendment B5: an image's source and the three
      // props the runtime sets from it name one image of this project
      const isImageProp =
        holder === IMAGE_HOLDER &&
        (next.name === "src" || AGENT_IMAGE_ASSET_PROPS.has(next.name));
      if (isImageProp === false) {
        refuse("attribute_value_not_allowed", next.name);
      }
      if (typeof next.value !== "string" || !imageAssetIds.has(next.value)) {
        refuse("image_not_found");
      }
      if (next.name !== "src") {
        const [source] = propOf(next.instanceId, "src");
        if (source?.type !== "asset" || source.value !== next.value) {
          refuse("image_source_not_allowed");
        }
      }
      continue;
    }
    if (holder === IMAGE_HOLDER && next.name === "src") {
      refuse("image_source_not_allowed");
    }
    if (attributeValueAllowed(holder, next.name, next as Prop) === false) {
      refuse("attribute_value_not_allowed", next.name);
    }
    if (next.name === "href" && hrefAllowed(next.value as string) === false) {
      refuse("link_not_allowed");
    }
    // an id is unique on the page (a duplicate's copied id included)
    if (
      next.name === "id" &&
      (idValueCounts.get(next.value as string) ?? 0) > 1
    ) {
      refuse("attribute_value_not_allowed", "id");
    }
    if (next.name === "rel" || next.name === "target") {
      linkHolders.add(next.instanceId);
    }
  }

  // a link that opens a new tab carries noopener
  for (const instanceId of linkHolders) {
    const [target] = propOf(instanceId, "target");
    const [rel] = propOf(instanceId, "rel");
    if (
      target?.value === "_blank" &&
      (typeof rel?.value !== "string" ||
        rel.value.split(/\s+/).includes("noopener") === false)
    ) {
      refuse("attribute_value_not_allowed", "rel");
    }
  }
};

// --- styles (rules 13 to 15) ------------------------------------------------

const STYLE_TOOLS: ReadonlySet<AgentWriteTool> = new Set([
  "website_insert_html",
  "website_set_styles",
  "website_duplicate_element",
  "website_delete_element",
  "website_attach_token",
]);

const countOf = (values: readonly string[], value: string) =>
  values.filter((item) => item === value).length;

const checkStyles = ({
  tool,
  before,
  after,
  created,
  removed,
  styleTargetId,
  imageAssetIds,
  attach,
}: {
  tool: AgentWriteTool;
  before: BuilderState;
  after: BuilderState;
  created: ReadonlySet<string>;
  removed: ReadonlySet<string>;
  styleTargetId: string | undefined;
  imageAssetIds: ReadonlySet<string>;
  attach: AgentAttachOption | undefined;
}) => {
  // a person's token may be put on an element only when every declaration
  // of it is one an agent could write (R-A3), judged once per token
  const attachableTokens = new Map<string, boolean>();
  const attachable = (tokenId: string) => {
    let answer = attachableTokens.get(tokenId);
    if (answer === undefined) {
      answer =
        before.styleSources?.get(tokenId)?.type === "token" &&
        tokenAttachable(tokenId, before.styles?.values() ?? [], imageAssetIds);
      attachableTokens.set(tokenId, answer);
    }
    return answer;
  };
  const beforeSources = before.styleSources ?? new Map<string, StyleSource>();
  const afterSources = after.styleSources ?? new Map<string, StyleSource>();
  const pageRoots = new Set(
    [...(before.pages?.pages.values() ?? [])].map((page) => page.rootInstanceId)
  );
  const targetIsPageRoot =
    styleTargetId !== undefined && pageRoots.has(styleTargetId);

  // Default deny: only these tools change styling at all, and a duplicate or
  // a delete only that of the elements it adds or removes.
  const changes = {
    styles: changedEntries(before.styles, after.styles),
    styleSources: changedEntries(beforeSources, afterSources),
    styleSourceSelections: changedEntries(
      before.styleSourceSelections,
      after.styleSourceSelections
    ),
  };
  if (STYLE_TOOLS.has(tool) === false) {
    for (const [namespace, entries] of Object.entries(changes)) {
      if (entries.length > 0) {
        notAllowed(namespace);
      }
    }
  }
  if (
    tool === "website_duplicate_element" ||
    tool === "website_delete_element"
  ) {
    const selectorsOf = (
      selections: BuilderState["styleSourceSelections"],
      sourceId: string
    ) =>
      [...(selections?.values() ?? [])]
        .filter((selection) => selection.values.includes(sourceId))
        .map((selection) => selection.instanceId);
    for (const entry of changes.styleSourceSelections) {
      if (
        created.has(entry.key) === false &&
        removed.has(entry.key) === false
      ) {
        notAllowed("styleSourceSelections");
      }
    }
    for (const entry of changes.styleSources) {
      const ownSelectors =
        entry.after !== undefined
          ? selectorsOf(after.styleSourceSelections, entry.key).every((id) =>
              created.has(id)
            )
          : selectorsOf(before.styleSourceSelections, entry.key).every((id) =>
              removed.has(id)
            );
      if (ownSelectors === false) {
        notAllowed("styleSources");
      }
    }
    for (const entry of changes.styles) {
      const sourceId = (entry.after ?? entry.before)!.styleSourceId;
      const sourceAdded =
        afterSources.has(sourceId) && beforeSources.has(sourceId) === false;
      const sourceRemoved =
        beforeSources.has(sourceId) && afterSources.has(sourceId) === false;
      if (sourceAdded === false && sourceRemoved === false) {
        notAllowed("styles");
      }
    }
  }
  // set_styles never styles an element that holds data or code; a page's
  // root may be styled, but not its custom properties
  if (tool === "website_set_styles" && styleTargetId !== undefined) {
    const target = before.instances?.get(styleTargetId);
    if (target !== undefined && targetIsPageRoot === false) {
      if (holdsData(target, before)) {
        refuse("element_holds_data");
      }
      if (holdsCode(target)) {
        refuse("element_holds_code");
      }
    }
  }
  const tokenNames = new Set(
    [...beforeSources.values()].flatMap((source) =>
      source.type === "token" ? [source.name] : []
    )
  );
  const addedLocals = new Set<string>();
  const addedTokens = new Set<string>();

  // rule 13: style sources are only added (a token with a new name), or a
  // local one removed
  for (const entry of changedEntries(beforeSources, afterSources)) {
    const old = entry.before;
    const next = entry.after;
    if (old !== undefined && next !== undefined) {
      notAllowed("styleSources");
    }
    if (next === undefined) {
      if (old!.type !== "local") {
        notAllowed("styleSources");
      }
      continue;
    }
    if (next.id !== entry.key) {
      notAllowed("styleSources");
    }
    if (next.type === "local" && keysWithin(next, ["type", "id"])) {
      addedLocals.add(next.id);
      continue;
    }
    if (
      next.type !== "token" ||
      typeof next.name !== "string" ||
      keysWithin(next, ["type", "id", "name"]) === false
    ) {
      notAllowed("styleSources");
    }
    const name = (next as { name: string }).name;
    // a name outside the importer's grammar: the closest reason is a style
    // the agent may not write
    if (tokenNameAllowed(name) === false) {
      refuse("style_not_allowed", name);
    }
    if (tokenNames.has(name)) {
      refuse("token_exists", name);
    }
    tokenNames.add(name);
    addedTokens.add(next.id);
  }
  if (addedTokens.size > AGENT_MAX_NEW_TOKENS) {
    refuse("too_many_tokens");
  }

  // rule 14: selections
  const selections = after.styleSourceSelections ?? new Map();
  const selectionCount = new Map<string, number>();
  for (const selection of selections.values()) {
    for (const value of selection.values) {
      selectionCount.set(value, (selectionCount.get(value) ?? 0) + 1);
    }
  }
  for (const entry of changedEntries(
    before.styleSourceSelections,
    after.styleSourceSelections
  )) {
    if (entry.key === ROOT_INSTANCE_ID) {
      refuse("root_style_not_allowed");
    }
    const next = entry.after;
    // A person's element keeps its styling: an insert selects sources on
    // its own new elements only; set_styles changes its target alone.
    if (tool === "website_insert_html") {
      const removedWithItsElement =
        next === undefined && after.instances?.has(entry.key) !== true;
      if (created.has(entry.key) === false && !removedWithItsElement) {
        notAllowed("styleSourceSelections");
      }
    }
    if (tool === "website_attach_token") {
      checkAttachEntry({
        entry,
        before,
        pageRoots,
        attach: attach!,
        attachable,
      });
    }
    if (tool === "website_set_styles") {
      const tokensOf = (values: readonly string[] | undefined) =>
        (values ?? []).filter(
          (value) =>
            (afterSources.get(value) ?? beforeSources.get(value))?.type ===
            "token"
        );
      // the values both sides hold keep their order: a token stays where
      // it was, above or below the local source
      const oldValues = entry.before?.values ?? [];
      const newValues = next?.values ?? [];
      const kept = (values: readonly string[], other: readonly string[]) =>
        values.filter((value) => other.includes(value));
      if (
        entry.key !== styleTargetId ||
        same(tokensOf(oldValues), tokensOf(newValues)) === false ||
        same(kept(oldValues, newValues), kept(newValues, oldValues)) === false
      ) {
        notAllowed("styleSourceSelections");
      }
    }
    if (next === undefined) {
      continue;
    }
    if (
      next.instanceId !== entry.key ||
      keysWithin(next, ["instanceId", "values"]) === false ||
      after.instances?.has(next.instanceId) !== true ||
      Array.isArray(next.values) === false
    ) {
      notAllowed("styleSourceSelections");
    }
    const old = new Set(entry.before?.values ?? []);
    for (const value of next.values) {
      const source = afterSources.get(value);
      if (source === undefined) {
        notAllowed("styleSourceSelections");
      }
      // an insert puts one of the site's tokens on its own new element only
      // when an agent could have written it (token reuse plan, Settled 7)
      if (
        tool === "website_insert_html" &&
        source!.type === "token" &&
        old.has(value) === false &&
        addedTokens.has(value) === false &&
        attachable(value) === false
      ) {
        refuse("token_not_allowed", value);
      }
      if (old.has(value) || source!.type === "token") {
        continue;
      }
      if (addedLocals.has(value) === false || selectionCount.get(value) !== 1) {
        notAllowed("styleSourceSelections");
      }
    }
  }

  // rule 15: declarations
  const rootSources = new Set(selections.get(ROOT_INSTANCE_ID)?.values ?? []);
  const targetSources = new Set([
    ...(before.styleSourceSelections?.get(styleTargetId ?? "")?.values ?? []),
    ...(selections.get(styleTargetId ?? "")?.values ?? []),
  ]);
  /** Whose styles these are: an insert writes its own sources, set_styles its target's local one. */
  const checkOwner = (styleSourceId: string, property: string) => {
    if (
      tool === "website_set_styles" &&
      targetIsPageRoot &&
      property.startsWith("--")
    ) {
      refuse("style_not_allowed", property);
    }
    if (tool === "website_insert_html") {
      const old = beforeSources.get(styleSourceId);
      if (old?.type === "local" && afterSources.has(styleSourceId)) {
        notAllowed("styles");
      }
    }
    if (tool === "website_set_styles") {
      const source =
        afterSources.get(styleSourceId) ?? beforeSources.get(styleSourceId);
      if (
        styleTargetId === undefined ||
        source?.type !== "local" ||
        targetSources.has(styleSourceId) === false ||
        (selectionCount.get(styleSourceId) ?? 0) > 1
      ) {
        notAllowed("styles");
      }
    }
  };
  for (const entry of changedEntries(before.styles, after.styles)) {
    const next = entry.after as StyleDecl | undefined;
    if (next === undefined) {
      checkOwner(entry.before!.styleSourceId, entry.before!.property);
      const source = beforeSources.get(entry.before!.styleSourceId);
      const removable =
        (source?.type === "local" && rootSources.has(source.id) === false) ||
        addedTokens.has(entry.before!.styleSourceId);
      if (removable === false) {
        notAllowed("styles");
      }
      continue;
    }
    if (
      entry.key !== getStyleDeclKey(next) ||
      keysWithin(next, [
        "styleSourceId",
        "breakpointId",
        "property",
        "value",
        "state",
        "listed",
      ]) === false ||
      (next.listed !== undefined && typeof next.listed !== "boolean")
    ) {
      notAllowed("styles");
    }
    if (styleDeclarationAllowed(next.property, next.value) === false) {
      refuse("style_not_allowed", next.property);
    }
    if (
      next.state !== undefined &&
      AGENT_STYLE_STATES.has(next.state) === false
    ) {
      refuse("state_not_allowed");
    }
    if (before.breakpoints?.has(next.breakpointId) !== true) {
      refuse("breakpoint_not_found");
    }
    const source = afterSources.get(next.styleSourceId);
    if (source === undefined) {
      notAllowed("styles");
    }
    if (rootSources.has(next.styleSourceId)) {
      refuse("root_style_not_allowed");
    }
    // 13.4: an agent never overwrites a token it did not add in this payload
    if (source!.type === "token" && addedTokens.has(source!.id) === false) {
      notAllowed("styles");
    }
    checkOwner(next.styleSourceId, next.property);
  }
};

/**
 * One changed selection under website_attach_token (token reuse plan, A1-4,
 * R-A4, and D2, D3): a named element, its list minus the token unchanged in
 * order, the token added once or taken off, never a page's root, never an
 * element that holds data or code, an attached token an agent could write,
 * and a detach only where it qualifies.
 */
const checkAttachEntry = ({
  entry,
  before,
  pageRoots,
  attach,
  attachable,
}: {
  entry: {
    key: string;
    before?: { values: string[] };
    after?: { values: string[] };
  };
  before: BuilderState;
  pageRoots: ReadonlySet<string>;
  attach: AgentAttachOption;
  attachable: (tokenId: string) => boolean;
}) => {
  const { tokenId } = attach;
  if (attach.targetIds.has(entry.key) === false || entry.after === undefined) {
    notAllowed("styleSourceSelections");
  }
  const old = entry.before?.values ?? [];
  const next = entry.after!.values;
  if (
    Array.isArray(next) === false ||
    same(
      old.filter((value) => value !== tokenId),
      next.filter((value) => value !== tokenId)
    ) === false
  ) {
    notAllowed("styleSourceSelections");
  }
  const added = countOf(old, tokenId) === 0 && countOf(next, tokenId) === 1;
  const taken = countOf(old, tokenId) >= 1 && countOf(next, tokenId) === 0;
  if ((attach.detach ? taken : added) === false) {
    notAllowed("styleSourceSelections");
  }
  if (pageRoots.has(entry.key)) {
    refuse("root_style_not_allowed");
  }
  const target = before.instances?.get(entry.key);
  if (target === undefined) {
    notAllowed("styleSourceSelections");
  }
  if (holdsData(target!, before)) {
    refuse("element_holds_data");
  }
  if (holdsCode(target!)) {
    refuse("element_holds_code");
  }
  if (attach.detach) {
    const qualifies = attach.detachable?.get(entry.key);
    if (
      qualifies === undefined ||
      (qualifies !== "any" && qualifies.has(tokenId) === false)
    ) {
      refuse("token_not_detachable", entry.key);
    }
  } else if (attachable(tokenId) === false) {
    refuse("token_not_allowed", tokenId);
  }
};

// --- the filter -------------------------------------------------------------

export const filterAgentPayload = ({
  tool,
  before,
  payload,
  imageAssetIds,
  restoreFrom,
  textTargetId,
  styleTargetId,
  duplicateSourceId,
  attach,
}: {
  tool: AgentWriteTool;
  /** createBuilderRuntimeState(build, assets, assetFolders) */
  before: BuilderState;
  payload: readonly BuilderPatchChange[];
  imageAssetIds: ReadonlySet<string>;
  /** Only the restore path passes this; it is the one exemption. */
  restoreFrom?: AgentSnapshotContent;
  /** website_set_text: the one instance whose text may change. */
  textTargetId?: string;
  /** website_set_styles: the one instance whose own local styles may change. */
  styleTargetId?: string;
  /** website_duplicate_element: the instance the copy is made from. */
  duplicateSourceId?: string;
  /** website_attach_token: the token, the elements, attach or detach. */
  attach?: AgentAttachOption;
}): Answer => {
  try {
    if (Array.isArray(payload) === false) {
      notAllowed("patch");
    }
    // rule 1: the six namespaces, nothing else
    for (const change of payload) {
      // the shape only: upstream's change schema also refuses the generated
      // record writes the runtime's own operations make
      if (
        change === null ||
        typeof change !== "object" ||
        typeof change.namespace !== "string" ||
        Array.isArray(change.patches) === false ||
        change.patches.some(
          (patch) => builderPatchSchema.safeParse(patch).success === false
        )
      ) {
        notAllowed("patch");
      }
      if (
        change.patches.length > 0 &&
        writable.has(change.namespace) === false
      ) {
        notAllowed(change.namespace);
      }
    }
    const changes = payload.filter((change) => change.patches.length > 0);

    // rule 2: the restore exemption, for the restore tool alone
    if (tool === "website_restore_snapshot") {
      const restored = checkRestore(changes, restoreFrom);
      return { ok: true, after: { ...before, ...restored } };
    }

    // rule 3: no root replace outside the restore
    for (const change of changes) {
      if (change.patches.some((patch) => patch.path.length === 0)) {
        notAllowed("root");
      }
    }

    // website_attach_token changes selections and nothing else, and only
    // with its option
    if (tool === "website_attach_token") {
      for (const change of changes) {
        if (change.namespace !== "styleSourceSelections") {
          notAllowed(change.namespace);
        }
      }
      if (attach === undefined) {
        notAllowed("styleSourceSelections");
      }
    }

    // rule 4: apply to a copy
    let after: BuilderState;
    try {
      after = applyBuilderPatchTransactions(before, [
        { id: "agent-filter", payload: changes },
      ]).state;
    } catch {
      return notAllowed("patch");
    }

    // rule 6: no catalog record a build holds is touched
    for (const namespace of AGENT_WRITABLE_NAMESPACES) {
      if (namespace === "pages") {
        continue;
      }
      const old = before[namespace] as ReadonlyMap<string, unknown> | undefined;
      const next = after[namespace] as ReadonlyMap<string, unknown> | undefined;
      for (const entry of changedEntries(old, next)) {
        if (
          entry.before !== undefined &&
          isOrganizeosCatalogResourceId(entry.key)
        ) {
          notAllowed("catalog");
        }
      }
    }

    // rule 7
    const createdRootId =
      before.pages !== undefined && after.pages !== undefined
        ? checkPages(tool, before.pages, after.pages)
        : undefined;
    if (tool === "website_create_page" && createdRootId === undefined) {
      notAllowed("pages");
    }
    // rules 8 to 10
    const { created, removed } = checkInstances({
      tool,
      before,
      after,
      createdRootId,
      textTargetId,
    });
    // rules 11 and 12
    checkProps({
      tool,
      before,
      after,
      imageAssetIds,
      created,
      duplicateSourceId,
    });
    // rules 13 to 15
    checkStyles({
      tool,
      before,
      after,
      created,
      removed,
      styleTargetId,
      imageAssetIds,
      attach,
    });
    return { ok: true, after };
  } catch (error) {
    if (error instanceof Refusal) {
      return { ok: false, refusal: error.refusal };
    }
    // anything unexpected is a refusal, never an accepted write
    return { ok: false, refusal: { reason: "change_not_allowed" } };
  }
};
