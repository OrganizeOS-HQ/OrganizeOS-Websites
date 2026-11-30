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
  classNamesOfTokens,
  definedKeys,
  detailOf,
  holderOf,
  holdsCode,
  holdsData,
  hrefAllowed,
  isInsertableInstance,
  isStaticExpressionText,
  pagePathAllowed,
  textReplaceable,
  tokenNameAllowed,
  type AgentRefusal,
} from "./organizeos-agent-rules.server";
import { styleDeclarationAllowed } from "./organizeos-agent-styles.server";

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
  | "website_restore_snapshot";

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

const checkRestore = (
  payload: readonly BuilderPatchChange[],
  restoreFrom: AgentSnapshotContent | undefined
) => {
  if (restoreFrom === undefined || payload.length !== 6) {
    notAllowed("restore");
  }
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
      if (
        keysMatch === false ||
        serialize(value as never) !== serialize(stored as never)
      ) {
        notAllowed("restore");
      }
    } catch (error) {
      if (error instanceof Refusal) {
        throw error;
      }
      notAllowed("restore");
    }
  }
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

const subtreeHoldsCode = (rootId: string, instances: Instances) => {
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
    if (holdsCode(instance)) {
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
  const created = new Set<string>();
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

  // Every id a child names exists; no existing element gains a second
  // reference or loses its last one while it stays; a moved subtree holds no
  // code (plan amendment B10).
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
    if (
      same([...beforeParents].sort(), [...afterParents].sort()) === false &&
      subtreeHoldsCode(id, beforeInstances)
    ) {
      refuse("element_holds_code");
    }
  }
  return created;
};

// --- props (rules 11 and 12) ------------------------------------------------

const PROP_KEYS = ["id", "instanceId", "name", "type", "value", "required"];

const addedTokenNames = (before: BuilderState, after: BuilderState) => {
  const names: string[] = [];
  for (const [id, source] of after.styleSources ?? new Map()) {
    if (source.type === "token" && before.styleSources?.has(id) !== true) {
      names.push(source.name);
    }
  }
  return names;
};

const checkProps = ({
  tool,
  before,
  after,
  imageAssetIds,
}: {
  tool: AgentWriteTool;
  before: BuilderState;
  after: BuilderState;
  imageAssetIds: ReadonlySet<string>;
}) => {
  const afterInstances = after.instances ?? new Map();
  const definedClasses = classNamesOfTokens(addedTokenNames(before, after));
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
    const holder = holderOf(holderInstance!)!;
    if (attributeAllowed(holder, next.name) === false) {
      if (next.name === "srcset") {
        refuse("image_source_not_allowed");
      }
      refuse("attribute_not_allowed", next.name);
    }
    if (next.name === "class") {
      // A class could hook an element into a person's own script or
      // stylesheet: only an insert sets one, and only to names its own new
      // tokens define (the fragment filter's rule, plan amendment B10).
      if (tool !== "website_insert_html") {
        refuse("attribute_not_allowed", "class");
      }
      const names =
        typeof next.value === "string"
          ? next.value.split(/\s+/).filter(Boolean)
          : [];
      if (
        names.length === 0 ||
        names.some((name) => definedClasses.has(name) === false)
      ) {
        refuse("attribute_value_not_allowed", "class");
      }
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
        const source = [...(after.props?.values() ?? [])].find(
          (prop) => prop.instanceId === next.instanceId && prop.name === "src"
        );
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
  }
};

// --- styles (rules 13 to 15) ------------------------------------------------

const checkStyles = ({
  tool,
  before,
  after,
  created,
  styleTargetId,
}: {
  tool: AgentWriteTool;
  before: BuilderState;
  after: BuilderState;
  created: ReadonlySet<string>;
  styleTargetId: string | undefined;
}) => {
  const beforeSources = before.styleSources ?? new Map<string, StyleSource>();
  const afterSources = after.styleSources ?? new Map<string, StyleSource>();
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
  const checkOwner = (styleSourceId: string) => {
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
      checkOwner(entry.before!.styleSourceId);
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
    checkOwner(next.styleSourceId);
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
      checkRestore(changes, restoreFrom);
      const { state } = applyBuilderPatchTransactions(before, [
        { id: "agent-filter", payload: changes },
      ]);
      return { ok: true, after: state };
    }

    // rule 3: no root replace outside the restore
    for (const change of changes) {
      if (change.patches.some((patch) => patch.path.length === 0)) {
        notAllowed("root");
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
    const created = checkInstances({
      tool,
      before,
      after,
      createdRootId,
      textTargetId,
    });
    // rules 11 and 12
    checkProps({ tool, before, after, imageAssetIds });
    // rules 13 to 15
    checkStyles({ tool, before, after, created, styleTargetId });
    return { ok: true, after };
  } catch (error) {
    if (error instanceof Refusal) {
      return { ok: false, refusal: error.refusal };
    }
    // anything unexpected is a refusal, never an accepted write
    return { ok: false, refusal: { reason: "change_not_allowed" } };
  }
};
