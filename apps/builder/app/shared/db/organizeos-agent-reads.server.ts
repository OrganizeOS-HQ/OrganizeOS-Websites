// OrganizeOS fork: the three reads the building tools add (OrganizeOS plan
// docs/superpowers/plans/2026-11-30-website-mcp-building-e1-fork-write-engine.md,
// task 8; spec 13.7). Each runs upstream's runtime read on the organization's
// own build and maps its answer to the contract, which is narrower: no read
// returns a Resource, a data source, a binding's expression or an embed's code
// (invariant 12). Ids in the arguments are looked up only in that build, and an
// element must be on the page named with it.
import {
  BuilderRuntimeError,
  builderRuntimeContext,
  executeBuilderRuntimeOperation,
} from "@webstudio-is/project-build/runtime";
import type { BuilderState } from "@webstudio-is/project-build/state";
import { toValue, type StyleValue } from "@webstudio-is/css-engine";
import type { Instance, Prop } from "@webstudio-is/sdk";
import type { Instance as SdkInstance } from "@webstudio-is/sdk";
import { isOnPage, type AgentBuild } from "./organizeos-agent-build.server";
import {
  AGENT_TEXT_PREVIEW_LENGTH,
  holdsCode,
  isInsertableInstance,
} from "./organizeos-agent-rules.server";
import {
  notFound,
  refused,
  type AgentAnswer,
  type AgentArgs,
} from "./organizeos-agent-contract.server";

export type AgentRuntimeExecutor = (args: {
  id: string;
  state: BuilderState;
  input: unknown;
}) => unknown;

const runRead = async <Result>(
  execute: AgentRuntimeExecutor,
  id: string,
  agent: AgentBuild,
  input: unknown
): Promise<Result | undefined> => {
  try {
    return (await execute({ id, state: agent.state, input })) as Result;
  } catch (error) {
    if (error instanceof BuilderRuntimeError && error.code === "NOT_FOUND") {
      return;
    }
    // anything else the runtime refuses is the caller's input
    throw new ReadRefused();
  }
};

/** A read the runtime refused: answered invalid_input, never thrown out. */
class ReadRefused extends Error {}

const answering = async <Result>(
  read: () => Promise<AgentAnswer<Result>>
): Promise<AgentAnswer<Result>> => {
  try {
    return await read();
  } catch (error) {
    if (error instanceof ReadRefused) {
      return refused("operation_refused");
    }
    throw error;
  }
};

export const defaultExecutor =
  (agent: Pick<AgentBuild, "projectId" | "version">): AgentRuntimeExecutor =>
  ({ id, state, input }) =>
    executeBuilderRuntimeOperation({
      id,
      state,
      input,
      context: {
        createId: builderRuntimeContext.createId,
        projectId: agent.projectId,
        projectVersion: agent.version,
      },
    });

const cut = (value: string, length: number) =>
  value.length > length ? value.slice(0, length) : value;

const cutOrNull = (value: string | undefined, length: number) =>
  value === undefined ? null : cut(value, length);

const cssText = (value: StyleValue) => {
  try {
    return cut(toValue(value), 2000);
  } catch {
    return "";
  }
};

/**
 * An element's own words: its direct text children only, and only for an
 * element the agent could have inserted that runs no code. A legacy script
 * tag, a head component or an embed never contributes text, and a child's
 * text is the child's own preview.
 */
const ownText = (instance: SdkInstance | undefined): string => {
  if (
    instance === undefined ||
    isInsertableInstance(instance) === false ||
    holdsCode(instance)
  ) {
    return "";
  }
  const text = instance.children
    .flatMap((child) =>
      child.type === "text" && child.placeholder !== true ? [child.value] : []
    )
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  return cut(text, AGENT_TEXT_PREVIEW_LENGTH);
};

// --- website_read_structure -------------------------------------------------

type Summary = {
  id: string;
  component: string;
  tag?: string;
  label?: string;
  childCount: number;
  depth: number;
  parentId?: string;
  indexWithinParent?: number;
};

export type ReadStructureResult = {
  page: { id: string; name: string; path: string };
  rootId: string;
  elements: Array<{
    id: string;
    component: string;
    tag: string | null;
    label: string | null;
    text: string;
    childCount: number;
    depth: number;
    parentId: string | null;
    index: number | null;
  }>;
  total: number;
  nextCursor: string | null;
};

const readStructureUnguarded = async (
  agent: AgentBuild,
  args: AgentArgs["website_read_structure"],
  execute: AgentRuntimeExecutor = defaultExecutor(agent)
): Promise<AgentAnswer<ReadStructureResult>> => {
  const { state } = agent;
  const page = state.pages?.pages.get(args.pageId);
  if (page === undefined) {
    return notFound;
  }
  const rootId = args.rootId ?? page.rootInstanceId;
  if (isOnPage(state, page.id, rootId) === false) {
    return notFound;
  }
  const listed = await runRead<{
    instances: Summary[];
    total: number;
    nextCursor?: string | null;
  }>(execute, "instances.list", agent, {
    rootInstanceId: rootId,
    maxDepth: args.maxDepth ?? 3,
    limit: args.limit ?? 100,
    ...(args.cursor === undefined ? {} : { cursor: args.cursor }),
  });
  if (listed === undefined) {
    return notFound;
  }
  const instances = state.instances ?? new Map<string, Instance>();
  return {
    ok: true,
    result: {
      page: {
        id: page.id,
        name: cut(page.name, 500),
        path: cut(page.path, 2048),
      },
      rootId,
      elements: listed.instances.slice(0, 200).map((summary) => ({
        id: summary.id,
        component: cut(summary.component, 200),
        tag: cutOrNull(summary.tag, 64),
        label: cutOrNull(summary.label, 500),
        text: ownText(instances.get(summary.id)),
        childCount: summary.childCount,
        depth: summary.depth,
        parentId: summary.parentId ?? null,
        index: summary.indexWithinParent ?? null,
      })),
      total: listed.total,
      nextCursor:
        typeof listed.nextCursor === "string"
          ? cut(listed.nextCursor, 512)
          : null,
    },
  };
};

// --- website_read_element ---------------------------------------------------

const ATTRIBUTE_TYPES = [
  "string",
  "number",
  "boolean",
  "string[]",
  "asset",
  "page",
  "json",
  "expression",
  "action",
  "resource",
  "parameter",
] as const;

type AttributeType = (typeof ATTRIBUTE_TYPES)[number] | "other";

/** Components whose props are plain attributes, never code or data. */
const VALUE_COMPONENTS: ReadonlySet<string> = new Set([
  "ws:element",
  "Image",
  "Box",
  "Text",
  "Heading",
]);
const HIDDEN_NAMES: ReadonlySet<string> = new Set(["code", "srcdoc"]);
// event handlers, and React's raw-HTML prop (any name starting "dangerously")
const HIDDEN_NAME = /^(on|dangerously)/i;

export type ReadElementResult = {
  element: {
    id: string;
    component: string;
    tag: string | null;
    label: string | null;
    childCount: number;
    parentId: string | null;
  };
  attributes: Array<{
    name: string;
    type: AttributeType;
    value?: string | number | boolean | string[];
  }>;
  styles: Array<{
    breakpointId: string;
    state: string | null;
    property: string;
    value: string;
  }>;
  tokens: Array<{ id: string; name: string }>;
};

/** The contract's value rule: plain values on plain elements only. */
const attributeValue = (
  component: string,
  prop: Prop
): string | number | boolean | string[] | undefined => {
  if (
    VALUE_COMPONENTS.has(component) === false ||
    HIDDEN_NAMES.has(prop.name) ||
    HIDDEN_NAME.test(prop.name)
  ) {
    return;
  }
  switch (prop.type) {
    case "string":
      return typeof prop.value === "string" ? cut(prop.value, 2000) : undefined;
    case "number":
      return typeof prop.value === "number" ? prop.value : undefined;
    case "boolean":
      return typeof prop.value === "boolean" ? prop.value : undefined;
    case "string[]":
      return Array.isArray(prop.value)
        ? prop.value
            .filter((item): item is string => typeof item === "string")
            .slice(0, 50)
            .map((item) => cut(item, 500))
        : undefined;
    case "asset":
      return typeof prop.value === "string"
        ? cut(`asset:${prop.value}`, 2000)
        : undefined;
    case "page":
      return typeof prop.value === "string"
        ? cut(`page:${prop.value}`, 2000)
        : undefined;
    default:
      return;
  }
};

const readElementUnguarded = async (
  agent: AgentBuild,
  args: AgentArgs["website_read_element"],
  execute: AgentRuntimeExecutor = defaultExecutor(agent)
): Promise<AgentAnswer<ReadElementResult>> => {
  const { state } = agent;
  if (isOnPage(state, args.pageId, args.elementId) === false) {
    return notFound;
  }
  const inspected = await runRead<
    Summary & {
      props?: Prop[];
      styles?: Array<{
        property: string;
        value: StyleValue;
        breakpoint: string;
        state?: string;
        source: string;
      }>;
    }
  >(execute, "instances.inspect", agent, {
    instanceId: args.elementId,
    include: ["props", "styles"],
  });
  if (inspected === undefined) {
    return notFound;
  }
  const attributes: ReadElementResult["attributes"] = [];
  for (const prop of (inspected.props ?? []).slice(0, 100)) {
    const type: AttributeType = (ATTRIBUTE_TYPES as readonly string[]).includes(
      prop.type
    )
      ? (prop.type as AttributeType)
      : "other";
    const value = attributeValue(inspected.component, prop);
    attributes.push({
      name: cut(prop.name, 128),
      type,
      ...(value === undefined ? {} : { value }),
    });
  }
  const styles = (inspected.styles ?? [])
    // local declarations only: token styles are read with website_read_design
    .filter((declaration) => declaration.source === "local")
    .slice(0, 500)
    .map((declaration) => ({
      breakpointId: cut(declaration.breakpoint, 64),
      state: cutOrNull(declaration.state, 64),
      property: cut(declaration.property, 128),
      value: cssText(declaration.value),
    }));
  const tokens: ReadElementResult["tokens"] = [];
  for (const sourceId of state.styleSourceSelections?.get(args.elementId)
    ?.values ?? []) {
    const source = state.styleSources?.get(sourceId);
    if (source?.type === "token" && tokens.length < 50) {
      tokens.push({ id: source.id, name: cut(source.name, 200) });
    }
  }
  return {
    ok: true,
    result: {
      element: {
        id: inspected.id,
        component: cut(inspected.component, 200),
        tag: cutOrNull(inspected.tag, 64),
        label: cutOrNull(inspected.label, 500),
        childCount: inspected.childCount,
        parentId: inspected.parentId ?? null,
      },
      attributes,
      styles,
      tokens,
    },
  };
};

// --- website_read_design ----------------------------------------------------

export type ReadDesignResult = {
  breakpoints: Array<{
    id: string;
    label: string;
    minWidth: number | null;
    maxWidth: number | null;
    condition: string | null;
  }>;
  tokens: Array<{
    id: string;
    name: string;
    styles: Array<{
      breakpointId: string;
      state: string | null;
      property: string;
      value: string;
    }>;
  }>;
  tokensTruncated: boolean;
  cssVariables: Array<{ name: string; value: string; scope: string }>;
  fonts: { uploaded: string[]; system: string[] };
};

const required = <Value>(value: Value | undefined): Value => {
  if (value === undefined) {
    throw new ReadRefused();
  }
  return value;
};

const readDesignUnguarded = async (
  agent: AgentBuild,
  execute: AgentRuntimeExecutor = defaultExecutor(agent)
): Promise<AgentAnswer<ReadDesignResult>> => {
  const { state } = agent;
  const breakpoints = required(
    await runRead<{
      breakpoints: Array<{
        id: string;
        label: string;
        minWidth?: number;
        maxWidth?: number;
        condition?: string;
      }>;
    }>(execute, "breakpoints.list", agent, { limit: 50 })
  );
  const tokens = required(
    await runRead<{
      tokens: Array<{ id: string; name: string }>;
      total: number;
      nextCursor?: string | null;
    }>(execute, "designTokens.list", agent, { limit: 200, withUsage: false })
  );
  const variables = required(
    await runRead<{
      vars: Array<{ name: string; value: string; scope: string }>;
    }>(execute, "cssVariables.list", agent, { limit: 200 })
  );
  const fonts = required(
    await runRead<{
      uploaded: Array<{ family: string }>;
      system: Array<{ family: string }>;
    }>(execute, "fonts.list", agent, { limit: 100 })
  );

  const stylesBySource = new Map<
    string,
    ReadDesignResult["tokens"][number]["styles"]
  >();
  for (const declaration of state.styles?.values() ?? []) {
    const list = stylesBySource.get(declaration.styleSourceId) ?? [];
    if (list.length < 100) {
      list.push({
        breakpointId: cut(declaration.breakpointId, 64),
        state: cutOrNull(declaration.state, 64),
        property: cut(declaration.property, 128),
        value: cssText(declaration.value),
      });
    }
    stylesBySource.set(declaration.styleSourceId, list);
  }

  return {
    ok: true,
    result: {
      breakpoints: breakpoints.breakpoints.slice(0, 50).map((breakpoint) => ({
        id: breakpoint.id,
        label: cut(breakpoint.label, 200),
        minWidth: breakpoint.minWidth ?? null,
        maxWidth: breakpoint.maxWidth ?? null,
        condition: cutOrNull(breakpoint.condition, 200),
      })),
      tokens: tokens.tokens.slice(0, 200).map((token) => ({
        id: token.id,
        name: cut(token.name, 200),
        styles: stylesBySource.get(token.id) ?? [],
      })),
      tokensTruncated:
        tokens.total > 200 ||
        (typeof tokens.nextCursor === "string" && tokens.tokens.length >= 200),
      cssVariables: variables.vars.slice(0, 200).map((variable) => ({
        name: cut(variable.name, 200),
        value: cut(variable.value, 500),
        scope: cut(variable.scope, 64),
      })),
      fonts: {
        uploaded: fonts.uploaded
          .slice(0, 100)
          .map((font) => cut(font.family, 200)),
        system: fonts.system.slice(0, 100).map((font) => cut(font.family, 200)),
      },
    },
  };
};

export const readStructure = (
  agent: AgentBuild,
  args: AgentArgs["website_read_structure"],
  execute?: AgentRuntimeExecutor
) => answering(() => readStructureUnguarded(agent, args, execute));

export const readElement = (
  agent: AgentBuild,
  args: AgentArgs["website_read_element"],
  execute?: AgentRuntimeExecutor
) => answering(() => readElementUnguarded(agent, args, execute));

export const readDesign = (agent: AgentBuild, execute?: AgentRuntimeExecutor) =>
  answering(() => readDesignUnguarded(agent, execute));
