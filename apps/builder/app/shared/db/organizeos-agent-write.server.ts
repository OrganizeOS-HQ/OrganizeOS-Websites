// OrganizeOS fork: the agent's writes (spec 4.1 as amended by 13.3, 13.5,
// 13.6 and 13.11; OrganizeOS plan
// docs/superpowers/plans/2026-11-30-website-mcp-building-e1-fork-write-engine.md,
// tasks 10 and 11 with amendments B3, B4, B5, B7, B8, B12 and the E1a notes).
//
// One write, in this order: the organization's project; its development
// build, one row read; the busy check; the tool's input, every id looked up
// only in that build; exactly one upstream runtime operation, which writes
// nothing; then commitThroughFilters, the only path to the build: the payload
// filter, the snapshot's prepare with a fresh organizeos-agent transaction
// id, and commitBuildTransactions with that id (the fork's save check runs
// inside it). Then settle, whose failure never fails a committed write. A
// lost compare-and-swap reloads and tries once more, then answers busy.
import { TRPCError } from "@trpc/server";
import type { BuilderPatchChange } from "@webstudio-is/project-build/contracts";
import {
  parseData,
  parseInstanceData,
  parsePages,
  parseStyles,
  parseStyleSourceSelections,
} from "@webstudio-is/project-build/persistence";
import {
  BuilderRuntimeError,
  builderRuntimeContext,
  executeBuilderRuntimeOperation,
  type BuilderRuntimeMutation,
} from "@webstudio-is/project-build/runtime";
import type { BuilderState } from "@webstudio-is/project-build/state";
import { camelCaseProperty } from "@webstudio-is/css-data";
import type { AppContext } from "@webstudio-is/trpc-interface/index.server";
import {
  getPagePath,
  ROOT_INSTANCE_ID,
  instances as instancesSchema,
  pages as pagesSchema,
  props as propsSchema,
  styleSourceSelections as styleSourceSelectionsSchema,
  styleSources as styleSourcesSchema,
  styles as stylesSchema,
  type Instance,
  type Prop,
  type StyleDecl,
} from "@webstudio-is/sdk";
import { commitBuildTransactions } from "~/services/api-build.server";
import {
  isOnPage,
  savedByAgent,
  savedRecently,
  loadAgentBuild,
  parentOf,
  type AgentBuild,
} from "./organizeos-agent-build.server";
import {
  busy,
  notAvailable,
  notFound,
  refused,
  type AgentAnswer,
  type AgentArgs,
  type AgentFailure,
  type AgentWriteCommon,
} from "./organizeos-agent-contract.server";
import {
  prepareAgentFragment,
  type AgentExistingToken,
} from "./organizeos-agent-fragment.server";
import {
  AGENT_WRITABLE_NAMESPACES,
  filterAgentPayload,
  type AgentAttachOption,
  type AgentSnapshotContent,
  type AgentWriteTool,
} from "./organizeos-agent-payload.server";
import {
  AGENT_CHILDLESS_HOLDERS,
  AGENT_PLAIN_PROP_TYPES,
  AGENT_TRANSACTION_PREFIX,
  IMAGE_FIX_BLOCKERS,
  IMAGE_HOLDER,
  IMAGE_WIDTH_PROPERTIES,
  attributeAllowed,
  attributeValueAllowed,
  expectedAttributeType,
  holderOf,
  holdsCode,
  holdsData,
  hrefAllowed,
  isInsertableInstance,
  isStaticExpressionText,
  pagePathAllowed,
  parseAssetSource,
  textReplaceable,
  type AgentRefusal,
} from "./organizeos-agent-rules.server";
import {
  markSnapshotSpent,
  prepareSnapshot,
  readSnapshotContent,
  readSnapshotAgentIds,
  readSnapshotDetachBasis,
  readSnapshotKeys,
  settleSnapshot,
  snapshotClientOf,
  type AgentSnapshotClient,
  type AgentSnapshotDetachBasis,
} from "./organizeos-agent-snapshot.server";
import {
  declaresImageWidth,
  isFitContent,
  parseAgentDeclarations,
  triggersImageFix,
  stylePropertyAllowed,
  tokenAttachable,
} from "./organizeos-agent-styles.server";
import { readLiveProjectId } from "./organizeos-agent.server";

export type AgentWriteOperation = AgentWriteTool;

export type AgentWriteRequest = {
  [Operation in AgentWriteOperation]: {
    organizationId: string;
    actorUserId: string;
    clientId?: string;
    operation: Operation;
    /** Already parsed by the route's strict schema. */
    args: AgentArgs[Operation];
  };
}[AgentWriteOperation];

export type AgentWriteAnswer = AgentAnswer<
  Record<string, unknown> & AgentWriteCommon
>;

export type AgentWriteDeps = {
  now: () => number;
  /** `${AGENT_TRANSACTION_PREFIX}${uuid}`, fresh for every commit attempt. */
  newTransactionId: () => string;
  /** The runtime's id factory. */
  createId: () => string;
  commit: typeof commitBuildTransactions;
  loadAgentBuild: (
    ctx: AppContext,
    organizationId: string
  ) => ReturnType<typeof loadAgentBuild>;
  snapshotClient: (ctx: AppContext) => AgentSnapshotClient;
};

export const defaultAgentWriteDeps: AgentWriteDeps = {
  now: () => Date.now(),
  newTransactionId: () => `${AGENT_TRANSACTION_PREFIX}${crypto.randomUUID()}`,
  createId: builderRuntimeContext.createId,
  commit: commitBuildTransactions,
  loadAgentBuild: (ctx, organizationId) => loadAgentBuild(ctx, organizationId),
  snapshotClient: snapshotClientOf,
};

/** Reason codes only: no id, text, HTML or value is ever logged here. */
const log = (code: string) => {
  console.error(`organizeos-agent: ${code}`);
};

const MAX_ATTEMPTS = 2;
const SETTLE_TRIES = 3;
const MAX_EXTERNAL_HOSTS = 500;

// --- lookups, only inside the loaded build ---------------------------------

const instanceOnPage = (
  agent: AgentBuild,
  pageId: string,
  instanceId: string
): Instance | undefined =>
  isOnPage(agent.state, pageId, instanceId)
    ? agent.state.instances?.get(instanceId)
    : undefined;

const isPageRoot = (agent: AgentBuild, instanceId: string) =>
  [...(agent.state.pages?.pages.values() ?? [])].some(
    (page) => page.rootInstanceId === instanceId
  );

const subtreeOf = (state: BuilderState, rootId: string): Instance[] => {
  const found: Instance[] = [];
  const stack = [rootId];
  const visited = new Set<string>();
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (visited.has(id)) {
      continue;
    }
    visited.add(id);
    const instance = state.instances?.get(id);
    if (instance === undefined) {
      continue;
    }
    found.push(instance);
    for (const child of instance.children) {
      if (child.type === "id") {
        stack.push(child.value);
      }
    }
  }
  return found;
};

const propsOf = (state: BuilderState, instanceId: string) => {
  const byName = new Map<string, Prop>();
  for (const prop of state.props?.values() ?? []) {
    if (prop.instanceId === instanceId) {
      byName.set(prop.name, prop);
    }
  }
  return byName;
};

/** Each style source's declarations, indexed once per build. */
const stylesBySource = (state: BuilderState) => {
  const index = new Map<string, StyleDecl[]>();
  for (const style of state.styles?.values() ?? []) {
    const list = index.get(style.styleSourceId) ?? [];
    list.push(style);
    index.set(style.styleSourceId, list);
  }
  return index;
};

/**
 * The project's tokens by name, for the insert's class step (token reuse
 * plan, A1-6): the id only when the name is unique, and whether the token
 * may be attached and sets an image's width, each computed only for a name
 * the insert reads (plan amendment P8).
 */
const existingTokensOf = (
  agent: AgentBuild
): ReadonlyMap<string, AgentExistingToken> => {
  const idsByName = new Map<string, string[]>();
  for (const source of agent.state.styleSources?.values() ?? []) {
    if (source.type === "token") {
      idsByName.set(source.name, [
        ...(idsByName.get(source.name) ?? []),
        source.id,
      ]);
    }
  }
  let index: Map<string, StyleDecl[]> | undefined;
  const stylesOf = (id: string) => {
    index ??= stylesBySource(agent.state);
    return index.get(id) ?? [];
  };
  const tokens = new Map<string, AgentExistingToken>();
  for (const [name, ids] of idsByName) {
    const id = ids.length === 1 ? ids[0] : undefined;
    let attachable: boolean | undefined;
    let setsImageWidth: boolean | undefined;
    tokens.set(name, {
      id,
      get attachable() {
        attachable ??=
          id !== undefined &&
          tokenAttachable(id, stylesOf(id), agent.imageAssetIds);
        return attachable;
      },
      get setsImageWidth() {
        setsImageWidth ??=
          id !== undefined && declaresImageWidth(new Set([id]), stylesOf(id));
        return setsImageWidth;
      },
    });
  }
  return tokens;
};

// --- the tool's input -------------------------------------------------------

type Plan = {
  operationId: string;
  input: unknown;
  filter: {
    textTargetId?: string;
    styleTargetId?: string;
    duplicateSourceId?: string;
    attach?: AgentAttachOption;
  };
  /** A last check of the filtered state before anything is committed. */
  expect?: (after: BuilderState) => AgentRefusal | undefined;
  /**
   * Drops patches of the runtime's payload that rewrite a value with itself,
   * before the filter judges it; the filter still judges what is committed.
   */
  tidy?: (payload: BuilderPatchChange[]) => BuilderPatchChange[];
  /**
   * Patches the planner adds to the runtime's payload (set_styles' image fix
   * taking its own width off), from the loaded build; the filter judges them
   * with the rest.
   */
  extra?: BuilderPatchChange[];
  result: (operationResult: Record<string, unknown>) => Record<string, unknown>;
};

type Planned = { ok: true; plan: Plan } | AgentFailure;

const planned = (plan: Plan): Planned => ({ ok: true, plan });

const isWithText = (instance: Instance) =>
  instance.children.some((child) => child.type === "text");

/**
 * Where an element may gain a child (the payload filter's parent rule, E1a):
 * a page root, or an insertable element that renders children and holds no
 * code and no data. Checked first so the answer names the reason.
 */
const parentRefusal = (
  agent: AgentBuild,
  parent: Instance
): AgentFailure | undefined => {
  if (isPageRoot(agent, parent.id)) {
    return;
  }
  if (holdsData(parent, agent.state)) {
    return refused("element_holds_data");
  }
  if (holdsCode(parent)) {
    return refused("element_holds_code");
  }
  if (
    isInsertableInstance(parent) === false ||
    AGENT_CHILDLESS_HOLDERS.has(holderOf(parent)!)
  ) {
    return refused("element_not_editable");
  }
};

const planCreatePage = (args: AgentArgs["website_create_page"]): Planned => {
  if (pagePathAllowed(args.path) === false) {
    return refused("path_not_allowed");
  }
  return planned({
    operationId: "pages.create",
    input: {
      name: args.name,
      path: args.path,
      // the fork, not the caller, makes the expression: one string literal
      title: JSON.stringify(args.title ?? args.name),
      ...(args.description === undefined
        ? {}
        : { meta: { description: JSON.stringify(args.description) } }),
    },
    filter: {},
    result: (result) => ({
      pageId: result.pageId,
      rootElementId: result.rootInstanceId,
    }),
  });
};

const pagesRefusal = () => refused("change_not_allowed", "pages");

const planUpdatePage = (
  agent: AgentBuild,
  args: AgentArgs["website_update_page"]
): Planned => {
  const pages = agent.state.pages;
  const page = pages?.pages.get(args.pageId);
  if (pages === undefined || page === undefined) {
    return notFound;
  }
  const values: Record<string, unknown> = {};
  if (args.name !== undefined) {
    values.name = args.name;
  }
  if (args.path !== undefined) {
    if (page.id === pages.homePageId) {
      return refused("path_not_allowed");
    }
    // plan amendment B7: a pattern path is a person's dynamic route
    if (/[:*?]/.test(page.path)) {
      return pagesRefusal();
    }
    const fullPath = getPagePath(page.id, {
      ...pages,
      pages: new Map(pages.pages).set(page.id, { ...page, path: args.path }),
    });
    if (
      pagePathAllowed(args.path) === false ||
      pagePathAllowed(fullPath) === false
    ) {
      return refused("path_not_allowed");
    }
    values.path = args.path;
  }
  if (args.title !== undefined) {
    // plan amendment B7: a bound title stays a person's
    if (isStaticExpressionText(page.title) === false) {
      return pagesRefusal();
    }
    values.title = JSON.stringify(args.title);
  }
  if (args.description !== undefined) {
    const current = page.meta?.description;
    if (current !== undefined && isStaticExpressionText(current) === false) {
      return pagesRefusal();
    }
    // Upstream's pages.update rewrites meta.custom unless it is sent; send the
    // page's own value back (from the build, never from the caller), so only
    // the description changes.
    values.meta = {
      description: JSON.stringify(args.description),
      ...(page.meta?.custom === undefined
        ? {}
        : { custom: structuredClone(page.meta.custom) }),
    };
  }
  const custom = page.meta?.custom;
  return planned({
    operationId: "pages.update",
    tidy: (payload) =>
      payload.map((change) =>
        change.namespace !== "pages"
          ? change
          : {
              ...change,
              patches: change.patches.filter((patch) =>
                (patch.op === "add" || patch.op === "replace") &&
                patch.path.length === 4 &&
                patch.path[0] === "pages" &&
                patch.path[1] === page.id &&
                patch.path[2] === "meta" &&
                patch.path[3] === "custom" &&
                custom !== undefined &&
                JSON.stringify(patch.value) === JSON.stringify(custom)
                  ? false
                  : true
              ),
            }
      ),
    input: { pageId: page.id, values },
    filter: {},
    result: () => ({ pageId: page.id }),
  });
};

const planInsertHtml = (
  agent: AgentBuild,
  args: AgentArgs["website_insert_html"]
): Planned => {
  const { state } = agent;
  if (state.pages?.pages.has(args.pageId) !== true) {
    return notFound;
  }
  const parent = instanceOnPage(agent, args.pageId, args.parentId);
  if (parent === undefined) {
    return notFound;
  }
  const unfit = parentRefusal(agent, parent);
  if (unfit !== undefined) {
    return unfit;
  }
  // plan amendment B12: the runtime would wrap the parent's text in spans
  if (isWithText(parent)) {
    return refused("parent_holds_text");
  }
  const existingIdValues = new Set<string>();
  for (const prop of state.props?.values() ?? []) {
    if (prop.name === "id" && prop.type === "string") {
      existingIdValues.add(prop.value);
    }
  }
  const prepared = prepareAgentFragment(args.html, {
    existingTokens: existingTokensOf(agent),
    breakpoints: state.breakpoints ?? new Map(),
    imageAssetIds: agent.imageAssetIds,
    existingIdValues,
  });
  if (prepared.ok === false) {
    return refused(prepared.refusal.reason, prepared.refusal.detail);
  }
  const fragment = prepared.value;
  const before = parent.children;
  const index = args.position === "end" ? before.length : args.position;
  if (index > before.length) {
    return refused("operation_refused");
  }
  return planned({
    operationId: "instances.insertFragment",
    input: {
      parentInstanceId: parent.id,
      fragment: fragment.fragment,
      mode: "append",
      // never conflictResolution, contentMode or templateNameConfirmation
      ...(args.position === "end" ? {} : { insertIndex: args.position }),
    },
    filter: {},
    // The parent must hold exactly its old children with the new roots at
    // the position; anything else means the runtime rearranged it.
    expect: (after) => {
      const next = after.instances?.get(parent.id)?.children ?? [];
      const added = next.length - before.length;
      const kept = [...next.slice(0, index), ...next.slice(index + added)];
      const inserted = next.slice(index, index + added);
      const createdHere = inserted.every(
        (child) =>
          child.type === "id" && state.instances?.has(child.value) === false
      );
      return added > 0 &&
        createdHere &&
        JSON.stringify(kept) === JSON.stringify(before)
        ? undefined
        : { reason: "parent_holds_text" };
    },
    result: (result) => {
      const roots = Array.isArray(result.rootInstanceIds)
        ? (result.rootInstanceIds as string[])
        : [];
      return {
        elementIds: roots.slice(0, 50),
        elementCount: fragment.elementCount,
        tokenCount: fragment.tokenCount,
        droppedCount: fragment.droppedCount,
        droppedClassCount: fragment.droppedClassCount,
        skippedSelectorCount: fragment.skippedSelectorCount,
        attachedTokenCount: fragment.attachedTokenCount,
        droppedClassNames: fragment.droppedClassNames,
      };
    },
  });
};

const planSetText = (
  agent: AgentBuild,
  args: AgentArgs["website_set_text"]
): Planned => {
  const element = instanceOnPage(agent, args.pageId, args.elementId);
  if (element === undefined) {
    return notFound;
  }
  if (textReplaceable(element) === false) {
    return element.children.some((child) => child.type !== "text")
      ? refused("element_has_children")
      : refused("element_not_editable");
  }
  return planned({
    operationId: "instances.setTextContent",
    input: {
      operation: "set",
      instanceId: element.id,
      text: args.text,
      mode: "text",
    },
    filter: { textTargetId: element.id },
    result: () => ({ elementId: element.id }),
  });
};

const valueType = (value: string | number | boolean) =>
  typeof value as "string" | "number" | "boolean";

const planSetAttributes = (
  agent: AgentBuild,
  args: AgentArgs["website_set_attributes"]
): Planned => {
  const element = instanceOnPage(agent, args.pageId, args.elementId);
  if (element === undefined) {
    return notFound;
  }
  // 13.1: only on an element that itself passes the insert allowlist
  if (isInsertableInstance(element) === false) {
    return refused("element_not_editable");
  }
  const holder = holderOf(element)!;
  const current = propsOf(agent.state, element.id);
  // plan amendment B7: a bound attribute stays a person's
  const bound = (name: string) => {
    const prop = current.get(name);
    return (
      prop !== undefined && AGENT_PLAIN_PROP_TYPES.has(prop.type) === false
    );
  };

  // The same allowlist for setting and removing: an agent removes only what
  // it could have set (never class, an event handler or a data- attribute).
  const nameRefusal = (name: string): AgentFailure | undefined => {
    if (name === "srcset") {
      return refused("image_source_not_allowed");
    }
    // class is never written by an agent (E1a): a class can hook a person's script
    if (name === "class" || attributeAllowed(holder, name) === false) {
      return refused("attribute_not_allowed", name);
    }
  };

  if (args.remove !== undefined) {
    const names = [...new Set(args.remove)];
    for (const name of names) {
      const refusal = nameRefusal(name);
      if (refusal !== undefined) {
        return refusal;
      }
      if (bound(name)) {
        return refused("element_holds_data");
      }
    }
    return planned({
      operationId: "instances.deleteProps",
      input: {
        deletions: names.map((name) => ({ instanceId: element.id, name })),
      },
      filter: {},
      result: () => ({ elementId: element.id }),
    });
  }

  const updates: Array<Record<string, unknown>> = [];
  const seen = new Set<string>();
  for (const { name, value } of args.set ?? []) {
    if (seen.has(name)) {
      return refused("attribute_not_allowed", name);
    }
    seen.add(name);
    const refusal = nameRefusal(name);
    if (refusal !== undefined) {
      return refusal;
    }
    if (bound(name)) {
      return refused("element_holds_data");
    }
    if (holder === IMAGE_HOLDER && name === "src") {
      const assetId =
        typeof value === "string" ? parseAssetSource(value) : undefined;
      if (assetId === undefined) {
        return refused("image_source_not_allowed");
      }
      if (agent.imageAssetIds.has(assetId) === false) {
        return refused("image_not_found");
      }
      updates.push({
        instanceId: element.id,
        name,
        type: "asset",
        value: assetId,
      });
      continue;
    }
    const type = valueType(value);
    const expected = /^aria-/.test(name)
      ? undefined
      : expectedAttributeType(holder, name);
    if (expected !== undefined && expected !== type) {
      return refused("attribute_value_not_allowed", name);
    }
    if (name === "href" && hrefAllowed(value as string) === false) {
      return refused("link_not_allowed");
    }
    const prop = {
      id: "",
      instanceId: element.id,
      name,
      type,
      value,
    } as Prop;
    if (attributeValueAllowed(holder, name, prop) === false) {
      return refused("attribute_value_not_allowed", name);
    }
    updates.push({ instanceId: element.id, name, type, value });
  }
  return planned({
    operationId: "instances.updateProps",
    input: { updates },
    filter: {},
    result: () => ({ elementId: element.id }),
  });
};

const planSetStyles = (
  agent: AgentBuild,
  args: AgentArgs["website_set_styles"]
): Planned => {
  const element = instanceOnPage(agent, args.pageId, args.elementId);
  if (element === undefined) {
    return notFound;
  }
  if (
    args.breakpointId !== undefined &&
    agent.state.breakpoints?.has(args.breakpointId) !== true
  ) {
    return refused("breakpoint_not_found");
  }
  const target = {
    instanceId: element.id,
    ...(args.breakpointId === undefined
      ? {}
      : { breakpoint: args.breakpointId }),
    ...(args.state === undefined ? {} : { state: args.state }),
  };
  let removedCount = 0;
  const result = (operationResult: Record<string, unknown>) => ({
    elementId: element.id,
    changedCount:
      (Array.isArray(operationResult.styleKeys)
        ? operationResult.styleKeys.length
        : 0) + removedCount,
  });
  if (args.remove !== undefined) {
    const deletions = [];
    for (const name of new Set(args.remove)) {
      const property = name.startsWith("--")
        ? name
        : camelCaseProperty(name as Parameters<typeof camelCaseProperty>[0]);
      if (stylePropertyAllowed(property) === false) {
        return refused("style_not_allowed", property);
      }
      deletions.push({ ...target, property });
    }
    return planned({
      operationId: "styles.deleteDeclarations",
      input: { deletions },
      filter: { styleTargetId: element.id },
      result,
    });
  }
  const parsed = parseAgentDeclarations(args.css ?? "");
  if (parsed.ok === false) {
    return refused(parsed.reason, parsed.detail);
  }
  const updates: Array<Record<string, unknown>> = parsed.declarations.map(
    (declaration) => ({
      ...target,
      property: declaration.property,
      value: declaration.value,
      createLocalIfMissing: true,
    })
  );
  // The image fix (token reuse plan, A1-6 with P2 and P3): an Image given a
  // height (not auto) and no width, inline size, object fit or aspect ratio,
  // in this write or in any source it wears, gets width: fit-content beside
  // it, in the same operation, at the call's breakpoint and state. The fix
  // already in its own local source, at another breakpoint or state, blocks
  // nothing (review item 1).
  const isImage = holderOf(element) === IMAGE_HOLDER;
  const worn = agent.state.styleSourceSelections?.get(element.id)?.values ?? [];
  const localId = worn.find(
    (value) => agent.state.styleSources?.get(value)?.type === "local"
  );
  const written = (properties: ReadonlySet<string>) =>
    parsed.declarations.some((declaration) =>
      properties.has(declaration.property)
    );
  if (
    isImage &&
    parsed.declarations.some((declaration) =>
      triggersImageFix(declaration.property, declaration.value)
    ) &&
    written(IMAGE_FIX_BLOCKERS) === false &&
    declaresImageWidth(
      new Set(worn),
      agent.state.styles?.values() ?? [],
      localId
    ) === false
  ) {
    updates.push({
      ...target,
      property: "width",
      value: { type: "keyword", value: "fit-content" },
      createLocalIfMissing: true,
    });
  }
  // A crop written later (object-fit or aspect-ratio, review item 4) takes the
  // fix off at that breakpoint and state: only width: fit-content, only in
  // the image's own local source, and not when the call writes a width.
  const extra: BuilderPatchChange[] = [];
  if (
    isImage &&
    localId !== undefined &&
    written(new Set(["objectFit", "aspectRatio"])) &&
    written(IMAGE_WIDTH_PROPERTIES) === false
  ) {
    const breakpointId = args.breakpointId ?? baseBreakpointIdOf(agent);
    for (const [key, style] of agent.state.styles ?? []) {
      if (
        style.styleSourceId === localId &&
        style.property === "width" &&
        style.breakpointId === breakpointId &&
        style.state === args.state &&
        isFitContent(style.value)
      ) {
        extra.push({
          namespace: "styles",
          patches: [{ op: "remove", path: [key] }],
        } as BuilderPatchChange);
      }
    }
    removedCount = extra.length;
  }
  return planned({
    operationId: "styles.updateDeclarations",
    input: { updates },
    filter: { styleTargetId: element.id },
    ...(extra.length > 0 ? { extra } : {}),
    result,
  });
};

/** The breakpoint the runtime writes to when a call names none. */
const baseBreakpointIdOf = (agent: AgentBuild) =>
  [...(agent.state.breakpoints?.values() ?? [])].find(
    (breakpoint) =>
      breakpoint.condition === undefined &&
      breakpoint.minWidth === undefined &&
      breakpoint.maxWidth === undefined
  )?.id ?? "base";

/** The runtime's payload with the planner's extra patches after it. */
const withExtra = (
  payload: BuilderPatchChange[],
  extra: readonly BuilderPatchChange[] | undefined
): BuilderPatchChange[] => {
  if (extra === undefined || extra.length === 0) {
    return payload;
  }
  const merged = payload.map((change) => ({
    ...change,
    patches: [...change.patches],
  })) as BuilderPatchChange[];
  for (const change of extra) {
    const existing = merged.find((item) => item.namespace === change.namespace);
    if (existing === undefined) {
      merged.push(structuredClone(change));
    } else {
      existing.patches.push(...(structuredClone(change.patches) as never[]));
    }
  }
  return merged;
};

const planMove = (
  agent: AgentBuild,
  args: AgentArgs["website_move_element"]
): Planned => {
  const element = instanceOnPage(agent, args.pageId, args.elementId);
  const parent = instanceOnPage(agent, args.pageId, args.parentId);
  if (element === undefined || parent === undefined) {
    return notFound;
  }
  if (isPageRoot(agent, element.id)) {
    return refused("element_not_editable");
  }
  const unfit = parentRefusal(agent, parent);
  if (unfit !== undefined) {
    return unfit;
  }
  return planned({
    operationId: "instances.move",
    input: {
      moves: [
        {
          instanceId: element.id,
          parentInstanceId: parent.id,
          ...(args.position === "end"
            ? { position: "end" }
            : { insertIndex: args.position }),
        },
      ],
    },
    filter: {},
    result: () => ({ elementId: element.id }),
  });
};

const planDuplicate = (
  agent: AgentBuild,
  args: AgentArgs["website_duplicate_element"]
): Planned => {
  const element = instanceOnPage(agent, args.pageId, args.elementId);
  if (element === undefined) {
    return notFound;
  }
  const parent = parentOf(agent.state, element.id);
  if (isPageRoot(agent, element.id) || parent === undefined) {
    return refused("element_not_editable");
  }
  return planned({
    operationId: "instances.duplicateAfterItself",
    input: { sourceInstanceId: element.id, parentInstanceId: parent.id },
    filter: { duplicateSourceId: element.id },
    result: (result) => ({ elementId: result.instanceId }),
  });
};

const planDelete = (
  agent: AgentBuild,
  args: AgentArgs["website_delete_element"]
): Planned => {
  const element = instanceOnPage(agent, args.pageId, args.elementId);
  if (element === undefined) {
    return notFound;
  }
  if (isPageRoot(agent, element.id)) {
    return refused("element_not_editable");
  }
  // decision 13.9-5: what holds data, only a person removes
  if (
    subtreeOf(agent.state, element.id).some((instance) =>
      holdsData(instance, agent.state)
    )
  ) {
    return refused("element_holds_data");
  }
  return planned({
    operationId: "instances.delete",
    input: { instanceIds: [element.id] },
    filter: {},
    result: (result) => ({
      removedCount: Array.isArray(result.instanceIds)
        ? result.instanceIds.length
        : 1,
    }),
  });
};

/**
 * Whether the snapshot is live for a detach (D1): settle answered true and
 * the row holds this attempt's build, version and last transaction id.
 */
type DetachBasis = AgentSnapshotDetachBasis | undefined;

const planAttachToken = (
  agent: AgentBuild,
  args: AgentArgs["website_attach_token"],
  basis: DetachBasis
): Planned => {
  const { state } = agent;
  const detach = args.detach === true;
  const token = state.styleSources?.get(args.tokenId);
  if (token?.type !== "token") {
    return notFound;
  }
  // R-A4, in this order per element: a page's root or :root, then on the
  // page, then data, then code
  const elements: Instance[] = [];
  for (const elementId of args.elementIds) {
    if (elementId === ROOT_INSTANCE_ID || isPageRoot(agent, elementId)) {
      return refused("root_style_not_allowed");
    }
    const element = instanceOnPage(agent, args.pageId, elementId);
    if (element === undefined) {
      return notFound;
    }
    if (holdsData(element, state)) {
      return refused("element_holds_data");
    }
    if (holdsCode(element)) {
      return refused("element_holds_code");
    }
    elements.push(element);
  }
  if (
    detach === false &&
    tokenAttachable(
      args.tokenId,
      state.styles?.values() ?? [],
      agent.imageAssetIds
    ) === false
  ) {
    return refused("token_not_allowed", args.tokenId);
  }
  // D2 and D4: a detach only from an element the AI tools added since a
  // person last changed the draft, or one they put this token on since then;
  // every named element, before the no-op, the first that fails named
  const detachable = new Map<string, "any" | ReadonlySet<string>>();
  if (detach) {
    for (const element of elements) {
      let qualifies: "any" | ReadonlySet<string> | undefined;
      if (basis !== undefined) {
        if (basis.instances.has(element.id) === false) {
          // clause one: the AI tools added the element since then
          qualifies = "any";
        } else if (basis.styleSourceSelections.size > 0) {
          // clause two: the element was there, and its record then (none
          // means no styles) did not hold this token. A record whose values
          // is not a list qualifies nothing, and an empty selections column
          // reads as one that cannot be told from a wiped one (review item 2)
          const record = basis.styleSourceSelections.get(element.id);
          if (
            record === undefined ||
            (Array.isArray(record.values) &&
              record.values.includes(args.tokenId) === false)
          ) {
            qualifies = new Set([args.tokenId]);
          }
        }
      }
      if (qualifies === undefined) {
        return refused("token_not_detachable", element.id);
      }
      detachable.set(element.id, qualifies);
    }
  }
  const wears = (element: Instance) =>
    state.styleSourceSelections
      ?.get(element.id)
      ?.values.includes(args.tokenId) === true;
  const expected = new Set(
    elements
      .filter((element) => wears(element) === detach)
      .map((element) => element.id)
  );
  return planned({
    operationId: detach ? "designTokens.detach" : "designTokens.attach",
    input: detach
      ? { designTokenId: args.tokenId, instanceIds: args.elementIds }
      : {
          designTokenId: args.tokenId,
          instanceIds: args.elementIds,
          position: "before-local",
        },
    filter: {
      attach: {
        tokenId: args.tokenId,
        targetIds: new Set(args.elementIds),
        detach,
        ...(detach ? { detachable } : {}),
      },
    },
    // exactly the expected elements' selections changed, nothing else
    expect: (after) => {
      const changed = new Set<string>();
      const ids = new Set([
        ...(state.styleSourceSelections?.keys() ?? []),
        ...(after.styleSourceSelections?.keys() ?? []),
      ]);
      for (const id of ids) {
        if (
          JSON.stringify(state.styleSourceSelections?.get(id)) !==
          JSON.stringify(after.styleSourceSelections?.get(id))
        ) {
          changed.add(id);
        }
      }
      return changed.size === expected.size &&
        [...changed].every((id) => expected.has(id))
        ? undefined
        : { reason: "change_not_allowed", detail: "styleSourceSelections" };
    },
    result: () => ({
      elementIds: args.elementIds,
      changedCount: expected.size,
    }),
  });
};

const planWrite = (
  agent: AgentBuild,
  request: Exclude<
    AgentWriteRequest,
    { operation: "website_restore_snapshot" }
  >,
  basis: DetachBasis
): Planned => {
  switch (request.operation) {
    case "website_create_page":
      return planCreatePage(request.args);
    case "website_update_page":
      return planUpdatePage(agent, request.args);
    case "website_insert_html":
      return planInsertHtml(agent, request.args);
    case "website_set_text":
      return planSetText(agent, request.args);
    case "website_set_attributes":
      return planSetAttributes(agent, request.args);
    case "website_set_styles":
      return planSetStyles(agent, request.args);
    case "website_move_element":
      return planMove(agent, request.args);
    case "website_duplicate_element":
      return planDuplicate(agent, request.args);
    case "website_delete_element":
      return planDelete(agent, request.args);
    case "website_attach_token":
      return planAttachToken(agent, request.args, basis);
  }
};

// --- the one runtime operation ----------------------------------------------

type Ran =
  | { ok: true; mutation: BuilderRuntimeMutation<Record<string, unknown>> }
  | AgentFailure;

const runOperation = async (
  deps: AgentWriteDeps,
  agent: AgentBuild,
  plan: Plan
): Promise<Ran> => {
  // a generated id that collides (CONFLICT, not a path) gets one fresh run
  for (let run = 0; run < 2; run += 1) {
    try {
      const mutation = (await executeBuilderRuntimeOperation({
        id: plan.operationId,
        state: agent.state,
        input: structuredClone(plan.input),
        context: {
          createId: deps.createId,
          projectId: agent.projectId,
          projectVersion: agent.version,
        },
      })) as BuilderRuntimeMutation<Record<string, unknown>>;
      if (mutation?.kind !== "mutation") {
        throw new Error("organizeos-agent: not a mutation");
      }
      return { ok: true, mutation };
    } catch (error) {
      if (error instanceof BuilderRuntimeError === false) {
        throw error;
      }
      if (error.code === "NOT_FOUND") {
        return notFound;
      }
      if (error.code === "CONFLICT") {
        // plan amendment B8: only the path conflict is path_taken
        if (
          (plan.operationId === "pages.create" ||
            plan.operationId === "pages.update") &&
          error.message.startsWith("Page path ")
        ) {
          return refused("path_taken");
        }
        if (run === 0) {
          continue;
        }
      }
      return refused("operation_refused");
    }
  }
  return refused("operation_refused");
};

// --- filter, then commit ------------------------------------------------------

type CommitOutcome =
  | { status: "refused"; refusal: AgentRefusal }
  | { status: "lost" }
  | { status: "save_refused" }
  | { status: "invalid" }
  | {
      status: "committed";
      version: number;
      transactionId: string;
      after: BuilderState;
    };

/**
 * The only way anything an agent asked for reaches the build: the payload
 * filter, then (for a write) the snapshot's prepare, then the commit, with
 * the payload the filter judged and nothing else. Nothing else in this module
 * calls deps.commit (a test pins that).
 */
const commitThroughFilters = async ({
  ctx,
  deps,
  agent,
  tool,
  payload,
  options,
  expect,
  prepare,
}: {
  ctx: AppContext;
  deps: AgentWriteDeps;
  agent: AgentBuild;
  tool: AgentWriteTool;
  payload: readonly BuilderPatchChange[];
  options: Plan["filter"] & { restoreFrom?: AgentSnapshotContent };
  expect?: Plan["expect"];
  /** Runs after the filters pass and before the commit; "moved" loses the attempt. */
  prepare?: (transactionId: string) => Promise<"moved" | "ready">;
}): Promise<CommitOutcome> => {
  // the judged payload is a copy: nothing can change it between filter and commit
  const judged = structuredClone(payload) as BuilderPatchChange[];
  const filtered = filterAgentPayload({
    tool,
    before: agent.state,
    payload: judged,
    imageAssetIds: agent.imageAssetIds,
    restoreFrom:
      tool === "website_restore_snapshot" ? options.restoreFrom : undefined,
    textTargetId: options.textTargetId,
    styleTargetId: options.styleTargetId,
    duplicateSourceId: options.duplicateSourceId,
    attach: options.attach,
  });
  if (filtered.ok === false) {
    return { status: "refused", refusal: filtered.refusal };
  }
  const expected = expect?.(filtered.after);
  if (expected !== undefined) {
    return { status: "refused", refusal: expected };
  }
  const transactionId = deps.newTransactionId();
  if (transactionId.startsWith(AGENT_TRANSACTION_PREFIX) === false) {
    throw new Error("organizeos-agent: transaction id without the prefix");
  }
  if (prepare !== undefined && (await prepare(transactionId)) === "moved") {
    return { status: "lost" };
  }
  try {
    const { version } = await deps.commit({
      ctx,
      projectId: agent.projectId,
      buildId: agent.buildId,
      clientVersion: agent.version,
      transactions: [{ id: transactionId, payload: judged }] as Parameters<
        AgentWriteDeps["commit"]
      >[0]["transactions"],
    });
    return {
      status: "committed",
      version,
      transactionId,
      after: filtered.after,
    };
  } catch (error) {
    if (error instanceof TRPCError && error.code === "CONFLICT") {
      return { status: "lost" };
    }
    // the save check, or a patch the build would not take (plan amendment B12)
    if (error instanceof TRPCError && error.code === "BAD_REQUEST") {
      return { status: "save_refused" };
    }
    // the commit validates what it writes against upstream's schemas and
    // throws before writing; a record a person saved long ago can fail them
    if (isValidationError(error)) {
      return { status: "invalid" };
    }
    throw error;
  }
};

const isValidationError = (error: unknown) =>
  error instanceof Error &&
  (error.name === "ZodError" ||
    error.name === "$ZodError" ||
    Array.isArray((error as { issues?: unknown }).issues));

// --- disclosure ---------------------------------------------------------------

/**
 * The hosts of absolute http(s) links the write added or changed (E1a's
 * disclosure item): the person sees them before publishing. Hosts only.
 */
export const externalHostsOf = (
  before: BuilderState,
  after: BuilderState
): string[] => {
  const hosts = new Set<string>();
  for (const [id, prop] of after.props ?? []) {
    if (prop.name !== "href" || prop.type !== "string") {
      continue;
    }
    const old = before.props?.get(id);
    if (old?.type === "string" && old.value === prop.value) {
      continue;
    }
    if (/^https?:/i.test(prop.value) === false) {
      continue;
    }
    try {
      const host = new URL(prop.value).host.toLowerCase();
      if (host !== "") {
        hosts.add(host);
      }
    } catch {
      // not a URL: nothing to disclose
    }
  }
  return [...hosts].sort().slice(0, MAX_EXTERNAL_HOSTS);
};

// --- the snapshot around a commit --------------------------------------------

/** Settle after a commit: errors are caught and retried, never answered. */
const settleQuietly = async (
  client: AgentSnapshotClient,
  projectId: string
): Promise<boolean> => {
  for (let attempt = 0; attempt < SETTLE_TRIES; attempt += 1) {
    try {
      return await settleSnapshot(client, projectId);
    } catch {
      // retried; the next prepare, restore or undo status heals it
    }
  }
  log("snapshot_settle_lost");
  return false;
};

/**
 * A person saved within the busy window. The snapshot row is read only for a
 * recent save, to tell the agent's commits from a person's (savedByAgent).
 */
const busyNow = async (
  client: AgentSnapshotClient,
  agent: AgentBuild,
  now: number
) =>
  savedRecently(agent, now) &&
  savedByAgent(agent, await readSnapshotAgentIds(client, agent.projectId)) ===
    false;

/**
 * The snapshot row a detach is judged against, only while it is live: settle
 * answered true and the row holds this build at its version and last
 * transaction id (the test website_restore_snapshot uses). Else undefined,
 * and no element qualifies.
 */
const detachBasisOf = async (
  client: AgentSnapshotClient,
  agent: AgentBuild
): Promise<DetachBasis | "moved"> => {
  const settled = await settleSnapshot(client, agent.projectId);
  const basis = await readSnapshotDetachBasis(client, agent.projectId);
  if (
    basis !== undefined &&
    basis.buildId === agent.buildId &&
    basis.agentVersion !== null &&
    basis.agentVersion > agent.version
  ) {
    // another agent write committed after this attempt loaded the build
    return "moved";
  }
  if (
    settled === false ||
    basis === undefined ||
    basis.buildId !== agent.buildId ||
    basis.agentVersion === null ||
    basis.agentVersion !== agent.version ||
    basis.agentTransactionId !== agent.lastTransactionId
  ) {
    return;
  }
  // a snapshot of this build holds its home page's root, which no agent
  // write removes: an instances list without it is not one (review item 2)
  const homeRootId = agent.state.pages?.pages.get(
    agent.state.pages.homePageId
  )?.rootInstanceId;
  if (homeRootId === undefined || basis.instances.has(homeRootId) === false) {
    return;
  }
  return basis;
};

// --- writes -------------------------------------------------------------------

const runToolWrite = async (
  ctx: AppContext,
  request: Exclude<
    AgentWriteRequest,
    { operation: "website_restore_snapshot" }
  >,
  deps: AgentWriteDeps
): Promise<AgentWriteAnswer> => {
  const client = deps.snapshotClient(ctx);
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const loaded = await deps.loadAgentBuild(ctx, request.organizationId);
    if (loaded.ok === false) {
      return notFound;
    }
    const agent = loaded.value;
    if (await busyNow(client, agent, deps.now())) {
      return busy;
    }
    // D1: a detach reads, on every attempt, whether the snapshot is live and
    // what the draft held when a person last changed it; nothing else does
    let basis: DetachBasis;
    if (
      request.operation === "website_attach_token" &&
      request.args.detach === true
    ) {
      const read = await detachBasisOf(client, agent);
      if (read === "moved" && attempt < MAX_ATTEMPTS - 1) {
        continue;
      }
      // after the last attempt a row still ahead qualifies nothing
      basis = read === "moved" ? undefined : read;
    }
    const prepared = planWrite(agent, request, basis);
    if (prepared.ok === false) {
      return prepared;
    }
    const { plan } = prepared;
    const ran = await runOperation(deps, agent, plan);
    if (ran.ok === false) {
      return ran;
    }
    const { mutation } = ran;
    if (
      (plan.extra === undefined || plan.extra.length === 0) &&
      (mutation.noop === true ||
        mutation.payload.every((change) => change.patches.length === 0))
    ) {
      // nothing to commit, so nothing to snapshot
      return {
        ok: true,
        result: {
          ...plan.result(mutation.result),
          version: agent.version,
          undoAvailable: await settleQuietly(client, agent.projectId),
          externalHosts: [],
        },
      };
    }
    const outcome = await commitThroughFilters({
      ctx,
      deps,
      agent,
      tool: request.operation,
      payload: withExtra(
        plan.tidy?.(mutation.payload) ?? mutation.payload,
        plan.extra
      ),
      options: plan.filter,
      expect: plan.expect,
      prepare: async (transactionId) =>
        (await prepareSnapshot(client, {
          projectId: agent.projectId,
          expectedVersion: agent.version,
          expectedTransactionId: agent.lastTransactionId,
          pendingTransactionId: transactionId,
          actorUserId: request.actorUserId,
          clientId: request.clientId ?? null,
        })) === "moved"
          ? "moved"
          : "ready",
    });
    if (outcome.status === "refused") {
      return refused(outcome.refusal.reason, outcome.refusal.detail);
    }
    if (outcome.status === "lost") {
      continue;
    }
    if (outcome.status === "save_refused" || outcome.status === "invalid") {
      return refused("change_not_allowed");
    }
    // Committed: from here on nothing answers anything but ok.
    let result: Record<string, unknown> = {};
    let externalHosts: string[] = [];
    try {
      result = plan.result(mutation.result);
      externalHosts = externalHostsOf(agent.state, outcome.after);
    } catch {
      log("write_result_lost");
    }
    return {
      ok: true,
      result: {
        ...result,
        version: outcome.version,
        undoAvailable: await settleQuietly(client, agent.projectId),
        externalHosts,
      },
    };
  }
  return busy;
};

// --- restore (spec 13.5, plan task 11 and amendment B4) --------------------

const restoreSchemas = {
  pages: pagesSchema,
  instances: instancesSchema,
  props: propsSchema,
  styles: stylesSchema,
  styleSources: styleSourcesSchema,
  styleSourceSelections: styleSourceSelectionsSchema,
} as const;

/**
 * The six root replaces, or undefined when a stored column does not parse or
 * fails the schema the commit validates it with.
 */
const restorePayload = (
  content: AgentSnapshotContent
): BuilderPatchChange[] | undefined => {
  // the stored columns parsed directly, never through the restore point's
  // hydrate, which migrates legacy forms and would then not equal the snapshot
  let values: Record<(typeof AGENT_WRITABLE_NAMESPACES)[number], unknown>;
  try {
    values = {
      pages: parsePages(content.pages),
      instances: parseInstanceData(content.instances),
      props: parseData(content.props),
      styles: parseStyles(content.styles),
      styleSources: parseData(content.styleSources),
      styleSourceSelections: parseStyleSourceSelections(
        content.styleSourceSelections
      ),
    };
  } catch {
    return;
  }
  for (const namespace of AGENT_WRITABLE_NAMESPACES) {
    if (
      restoreSchemas[namespace].safeParse(values[namespace]).success === false
    ) {
      return;
    }
  }
  return AGENT_WRITABLE_NAMESPACES.map(
    (namespace) =>
      ({
        namespace,
        patches: [{ op: "replace", path: [], value: values[namespace] }],
      }) as BuilderPatchChange
  );
};

const runRestore = async (
  ctx: AppContext,
  request: Extract<
    AgentWriteRequest,
    { operation: "website_restore_snapshot" }
  >,
  deps: AgentWriteDeps
): Promise<AgentWriteAnswer> => {
  const client = deps.snapshotClient(ctx);
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const loaded = await deps.loadAgentBuild(ctx, request.organizationId);
    if (loaded.ok === false) {
      return notFound;
    }
    const agent = loaded.value;
    if (await busyNow(client, agent, deps.now())) {
      return busy;
    }
    // plan amendment B3: settle first, and restore only a settled snapshot
    const settled = await settleSnapshot(client, agent.projectId);
    const content = await readSnapshotContent(client, agent.projectId);
    if (
      content === undefined ||
      content.agentVersion === null ||
      content.agentTransactionId === null
    ) {
      return notAvailable("nothing_to_restore");
    }
    if (
      settled === false ||
      content.buildId !== agent.buildId ||
      content.agentVersion !== agent.version ||
      content.agentTransactionId !== agent.lastTransactionId
    ) {
      return notAvailable("draft_changed");
    }
    // Old data a person saved may not parse or may fail today's schemas;
    // the commit would throw on it, so it is refused here, changing nothing.
    const payload = restorePayload(content);
    if (payload === undefined) {
      return notAvailable("restore_refused");
    }
    const outcome = await commitThroughFilters({
      ctx,
      deps,
      agent,
      tool: "website_restore_snapshot",
      payload,
      options: { restoreFrom: content },
    });
    if (outcome.status === "refused") {
      // the payload is built from the columns the filter compares: this is
      // a defect, logged, and answered as a restore that cannot happen
      log("restore_filter_refused");
      return notAvailable("restore_refused");
    }
    if (outcome.status === "lost") {
      continue;
    }
    if (outcome.status === "save_refused" || outcome.status === "invalid") {
      return notAvailable("restore_refused");
    }
    try {
      await markSnapshotSpent(client, {
        projectId: agent.projectId,
        agentVersion: content.agentVersion,
        agentTransactionId: content.agentTransactionId,
        restoreTransactionId: outcome.transactionId,
      });
    } catch {
      // harmless: the row no longer matches the build, so settle answers
      // false; only the next write's busy check sees a person's save
      log("snapshot_spend_lost");
    }
    let externalHosts: string[] = [];
    try {
      externalHosts = externalHostsOf(agent.state, outcome.after);
    } catch {
      log("write_result_lost");
    }
    return {
      ok: true,
      result: { version: outcome.version, undoAvailable: false, externalHosts },
    };
  }
  return busy;
};

export const runAgentWrite = (
  ctx: AppContext,
  request: AgentWriteRequest,
  deps: AgentWriteDeps = defaultAgentWriteDeps
): Promise<AgentWriteAnswer> =>
  request.operation === "website_restore_snapshot"
    ? runRestore(ctx, request, deps)
    : runToolWrite(ctx, request, deps);

// --- website_undo_status ---------------------------------------------------------

export const readUndoStatus = async (
  ctx: AppContext,
  organizationId: string,
  deps: Pick<AgentWriteDeps, "snapshotClient"> = defaultAgentWriteDeps
): Promise<AgentAnswer<{ undoAvailable: boolean; takenAt: string | null }>> => {
  const projectId = await readLiveProjectId(
    ctx.postgrest.client,
    organizationId
  );
  if (projectId === undefined) {
    return notFound;
  }
  const build = await ctx.postgrest.client
    .from("Build")
    .select("id, version, lastTransactionId")
    .eq("projectId", projectId)
    .is("deployment", null)
    .order("createdAt", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (build.error) {
    throw build.error;
  }
  if (build.data === null) {
    return notFound;
  }
  const client = deps.snapshotClient(ctx);
  const none = {
    ok: true,
    result: { undoAvailable: false, takenAt: null },
  } as const;
  if ((await settleSnapshot(client, projectId)) === false) {
    return none;
  }
  const keys = await readSnapshotKeys(client, projectId);
  if (
    keys === undefined ||
    keys.buildId !== build.data.id ||
    keys.agentVersion !== build.data.version ||
    keys.agentTransactionId !== build.data.lastTransactionId
  ) {
    return none;
  }
  return { ok: true, result: { undoAvailable: true, takenAt: keys.createdAt } };
};
