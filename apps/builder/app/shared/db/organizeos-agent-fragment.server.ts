// OrganizeOS fork: the fragment filter of website_insert_html (spec 4.3 as
// amended by 13.1, 13.2 and 13.4; plan task 4 and amendments B2, B5, B10).
// An AI model, which a prompt can steer, writes the HTML. Upstream's importer
// turns it into a fragment; this filter reduces that fragment to inert
// layout, text and styling, or refuses the whole insert naming the first
// offending element. It is an allowlist: a component, tag, attribute, prop
// type, style value or state it does not know is refused. Nothing it accepts
// can carry code, a data binding, a URL a page loads by itself, or CSS that
// leaves its declaration.
import { equalMedia } from "@webstudio-is/css-engine";
import { generateFragmentFromHtml } from "@webstudio-is/project-build/runtime";
import {
  elementComponent,
  ROOT_INSTANCE_ID,
  tags,
  type Breakpoint,
  type Breakpoints,
  type Instance,
  type Prop,
  type WebstudioFragment,
} from "@webstudio-is/sdk";
import {
  AGENT_ATTACHABLE_CLASS_NAME,
  AGENT_HTML_MAX_BYTES,
  AGENT_IMAGE_ASSET_PROPS,
  AGENT_INSERTABLE_TAGS,
  AGENT_MAX_DEPTH,
  AGENT_MAX_INSTANCES,
  AGENT_MAX_NEW_TOKENS,
  AGENT_REPORTED_CLASS_NAME,
  AGENT_REPORTED_CLASS_NAMES_MAX,
  AGENT_STYLE_STATES,
  IMAGE_FIX_BLOCKERS,
  IMAGE_HOLDER,
  attributeAllowed,
  attributeValueAllowed,
  AGENT_CHILDLESS_HOLDERS,
  definedKeys,
  detailOf,
  holderOf,
  hrefAllowed,
  parseAssetSource,
  tokenNameAllowed,
  type AgentRefusal,
} from "./organizeos-agent-rules.server";
import {
  styleDeclarationAllowed,
  triggersImageFix,
} from "./organizeos-agent-styles.server";

export type AgentFragmentRefusal = AgentRefusal;

/** One name of the project's design tokens (token reuse plan, A1-3). */
export type AgentExistingToken = {
  /** The token's id when its name is unique; undefined when two or more share it. */
  id: string | undefined;
  /** tokenAttachable, computed by the write module (when first read). */
  attachable: boolean;
  /** declaresImageWidth over this token alone. */
  setsImageWidth: boolean;
};

export type AgentFragmentContext = {
  /** The project's design tokens by name. */
  existingTokens: ReadonlyMap<string, AgentExistingToken>;
  /** The project's breakpoints. */
  breakpoints: Breakpoints;
  /** This project's assets with type "image". */
  imageAssetIds: ReadonlySet<string>;
  /** The id attribute values the build's props already hold. */
  existingIdValues: ReadonlySet<string>;
};

export type AgentPreparedFragment = {
  /**
   * With asset:<id> sources rewritten, class props dropped, skippedSelectors
   * removed, existing tokens referenced and image widths added.
   */
  fragment: WebstudioFragment;
  rootCount: number;
  elementCount: number;
  tokenCount: number;
  droppedCount: number;
  /** Dropped (element, class name) pairs: names that attached nothing. */
  droppedClassCount: number;
  skippedSelectorCount: number;
  /** Attached (element, existing token) pairs. */
  attachedTokenCount: number;
  /** Distinct dropped names in document order, reportable ones only, first 20. */
  droppedClassNames: string[];
};

type CheckedFragment = Omit<
  AgentPreparedFragment,
  "droppedCount" | "attachedTokenCount" | "droppedClassNames"
> & {
  /**
   * Each element's distinct class names, in document order; the attach step
   * resolves them after the whole check (R-A7). droppedClassCount here counts
   * only class props that were not text.
   */
  classNamesByInstance: Map<string, string[]>;
};

type Answer<Value> =
  | { ok: true; value: Value }
  | { ok: false; refusal: AgentFragmentRefusal };

const refuse = (
  reason: AgentFragmentRefusal["reason"],
  detail?: string
): { ok: false; refusal: AgentFragmentRefusal } => {
  const safeDetail = detail === undefined ? undefined : detailOf(detail);
  return {
    ok: false,
    refusal:
      safeDetail === undefined ? { reason } : { reason, detail: safeDetail },
  };
};

const FRAGMENT_KEYS: ReadonlySet<string> = new Set([
  "children",
  "instances",
  "props",
  "dataSources",
  "resources",
  "assets",
  "breakpoints",
  "styleSources",
  "styleSourceSelections",
  "styles",
  "referenceTokenIds",
  "skippedSelectors",
]);
const PROP_KEYS: ReadonlySet<string> = new Set([
  "id",
  "instanceId",
  "name",
  "type",
  "value",
]);
const STYLE_KEYS: ReadonlySet<string> = new Set([
  "styleSourceId",
  "breakpointId",
  "property",
  "value",
  "state",
  "listed",
]);
const PLAIN_PROP_TYPES: ReadonlySet<string> = new Set([
  "string",
  "number",
  "boolean",
]);

const onlyKeys = (record: object, allowed: ReadonlySet<string>) =>
  definedKeys(record).every((key) => allowed.has(key));

/** Instances in document order: depth first from the roots, then any not reached. */
const documentOrder = (
  roots: Instance["children"],
  instances: ReadonlyMap<string, Instance>
): { ordered: Instance[]; depth: number } => {
  const ordered: Instance[] = [];
  const visited = new Set<string>();
  let maxDepth = 0;
  // An explicit stack, so a deep or cyclic fragment cannot exhaust the call stack.
  const stack: Array<{ id: string; depth: number }> = [];
  const pushChildren = (children: Instance["children"], depth: number) => {
    for (let index = children.length - 1; index >= 0; index -= 1) {
      const child = children[index];
      if (child.type === "id") {
        stack.push({ id: child.value, depth });
      }
    }
  };
  pushChildren(roots, 1);
  while (stack.length > 0) {
    const { id, depth } = stack.pop()!;
    const instance = instances.get(id);
    if (instance === undefined || visited.has(id)) {
      continue;
    }
    visited.add(id);
    ordered.push(instance);
    maxDepth = Math.max(maxDepth, depth);
    pushChildren(instance.children, depth + 1);
  }
  for (const instance of instances.values()) {
    if (visited.has(instance.id) === false) {
      ordered.push(instance);
    }
  }
  return { ordered, depth: maxDepth };
};

const checkInstance = (instance: Instance): Answer<undefined> => {
  if (instance.component === "HtmlEmbed" && instance.label === "Script") {
    return refuse("tag_not_allowed", "script");
  }
  if (instance.component === "HtmlEmbed" && instance.label === "Style") {
    return refuse("style_block_not_allowed");
  }
  if (instance.component === elementComponent) {
    if (
      typeof instance.tag !== "string" ||
      AGENT_INSERTABLE_TAGS.has(instance.tag) === false
    ) {
      return refuse("tag_not_allowed", instance.tag);
    }
  } else if (instance.component === IMAGE_HOLDER) {
    if (instance.tag !== undefined) {
      return refuse("tag_not_allowed", IMAGE_HOLDER);
    }
  } else {
    return refuse("tag_not_allowed", instance.component);
  }
  if (
    instance.label !== undefined ||
    instance.name !== undefined ||
    instance.type !== "instance" ||
    onlyKeys(
      instance,
      new Set(["type", "id", "component", "tag", "children"])
    ) === false
  ) {
    return refuse("tag_not_allowed", holderOf(instance));
  }
  if (
    AGENT_CHILDLESS_HOLDERS.has(holderOf(instance)!) &&
    instance.children.length > 0
  ) {
    return refuse("tag_not_allowed", holderOf(instance));
  }
  return { ok: true, value: undefined };
};

/**
 * Checks a fragment (the importer's, or a hand-built one in tests) against
 * the insert rules and returns the fragment to insert: steps 3 to 10 of plan
 * task 4, in that order; the first failure answers.
 */
export const checkAgentFragment = (
  input: WebstudioFragment & { skippedSelectors?: string[] },
  context: AgentFragmentContext
): Answer<CheckedFragment> => {
  const { skippedSelectors = [], ...rest } = structuredClone(input);
  const fragment: WebstudioFragment = rest;

  if (onlyKeys(input, FRAGMENT_KEYS) === false) {
    return refuse("operation_refused");
  }

  // 3. data: the importer never emits any, so any is a hand-built bypass
  if (
    fragment.resources.length > 0 ||
    fragment.dataSources.length > 0 ||
    fragment.assets.length > 0 ||
    (fragment.referenceTokenIds?.length ?? 0) > 0
  ) {
    return refuse("data_not_allowed");
  }
  delete fragment.referenceTokenIds;
  const childrenPlain = (children: Instance["children"]) =>
    Array.isArray(children) &&
    children.every(
      (child) =>
        (child.type === "id" || child.type === "text") &&
        typeof child.value === "string"
    );
  if (
    childrenPlain(fragment.children) === false ||
    fragment.instances.some((instance) => !childrenPlain(instance.children)) ||
    fragment.props.some((prop) => PLAIN_PROP_TYPES.has(prop.type) === false)
  ) {
    return refuse("data_not_allowed");
  }

  // 4. size
  if (fragment.instances.length > AGENT_MAX_INSTANCES) {
    return refuse("too_many_elements");
  }
  const instances = new Map<string, Instance>();
  for (const instance of fragment.instances) {
    if (instances.has(instance.id) || instance.id === ROOT_INSTANCE_ID) {
      return refuse("operation_refused");
    }
    instances.set(instance.id, instance);
  }
  const { ordered, depth } = documentOrder(fragment.children, instances);
  if (depth > AGENT_MAX_DEPTH) {
    return refuse("too_deep");
  }

  // 5. instances, in document order
  for (const instance of ordered) {
    const checked = checkInstance(instance);
    if (checked.ok === false) {
      return checked;
    }
  }

  // 6. props, in document order of their instances
  const propsByInstance = new Map<string, Prop[]>();
  for (const prop of fragment.props) {
    if (
      instances.has(prop.instanceId) === false ||
      onlyKeys(prop, PROP_KEYS) === false
    ) {
      return refuse("operation_refused");
    }
    const list = propsByInstance.get(prop.instanceId) ?? [];
    list.push(prop);
    propsByInstance.set(prop.instanceId, list);
  }
  let droppedClassCount = 0;
  const classNamesByInstance = new Map<string, string[]>();
  const idValues = new Set(context.existingIdValues);
  const nextProps: Prop[] = [];
  for (const instance of ordered) {
    const holder = holderOf(instance)!;
    const props = propsByInstance.get(instance.id) ?? [];
    let imageAssetId: string | undefined;
    const names = new Set<string>();
    for (const prop of props) {
      // one prop per name: the generator keeps the last, which a check of
      // the first would not have judged
      if (names.has(prop.name)) {
        return refuse("attribute_not_allowed", prop.name);
      }
      names.add(prop.name);
      if (holder === IMAGE_HOLDER && prop.name === "src") {
        const assetId =
          prop.type === "string" ? parseAssetSource(prop.value) : undefined;
        if (assetId === undefined) {
          return refuse("image_source_not_allowed");
        }
        if (context.imageAssetIds.has(assetId) === false) {
          return refuse("image_not_found");
        }
        imageAssetId = assetId;
        nextProps.push({
          id: prop.id,
          instanceId: prop.instanceId,
          name: "src",
          type: "asset",
          value: assetId,
        });
        continue;
      }
      if (attributeAllowed(holder, prop.name) === false) {
        return prop.name === "srcset"
          ? refuse("image_source_not_allowed")
          : refuse("attribute_not_allowed", prop.name);
      }
      if (prop.name === "class") {
        // A class could hook this element into a person's own script or
        // stylesheet, and styles ride on tokens: no class is ever written.
        // Its names are kept aside, to attach the site's own tokens.
        if (typeof prop.value === "string") {
          classNamesByInstance.set(instance.id, [
            // HTML's whitespace, not JavaScript's \s
            ...new Set(prop.value.split(/[ \t\n\f\r]+/).filter(Boolean)),
          ]);
        } else {
          droppedClassCount += 1;
        }
        continue;
      }
      if (attributeValueAllowed(holder, prop.name, prop) === false) {
        return refuse("attribute_value_not_allowed", prop.name);
      }
      if (
        prop.name === "href" &&
        (prop.type !== "string" || hrefAllowed(prop.value) === false)
      ) {
        return refuse("link_not_allowed");
      }
      if (prop.name === "id") {
        // an id is unique on the page: never one the site has, never twice
        if (idValues.has(prop.value as string)) {
          return refuse("attribute_value_not_allowed", "id");
        }
        idValues.add(prop.value as string);
      }
      nextProps.push(prop);
    }
    const target = props.find((prop) => prop.name === "target");
    if (target?.value === "_blank") {
      // a page opened in a new tab never gets a handle on this one
      const rel = nextProps.find(
        (prop) => prop.instanceId === instance.id && prop.name === "rel"
      );
      if (rel === undefined) {
        nextProps.push({
          id: `${instance.id}:rel`,
          instanceId: instance.id,
          name: "rel",
          type: "string",
          value: "noopener",
        });
      } else if (
        (rel.value as string).split(/\s+/).includes("noopener") === false
      ) {
        rel.value = `${rel.value} noopener`;
      }
    }
    if (imageAssetId !== undefined) {
      // Plan amendment B5: what instances.updateProps does for an image
      // source, the insert does too.
      for (const name of AGENT_IMAGE_ASSET_PROPS) {
        if (props.some((prop) => prop.name === name) === false) {
          nextProps.push({
            id: `${instance.id}:${name}`,
            instanceId: instance.id,
            name,
            type: "asset",
            value: imageAssetId,
          });
        }
      }
    }
  }
  fragment.props = nextProps;

  // 7. no site-wide styles
  const styleSourceIds = new Set<string>();
  for (const source of fragment.styleSources) {
    const shapeAllowed =
      source.type === "local"
        ? onlyKeys(source, new Set(["type", "id"]))
        : source.type === "token" &&
          typeof source.name === "string" &&
          onlyKeys(source, new Set(["type", "id", "name"]));
    if (shapeAllowed === false || styleSourceIds.has(source.id)) {
      return refuse("operation_refused");
    }
    styleSourceIds.add(source.id);
  }
  for (const selection of fragment.styleSourceSelections) {
    if (selection.instanceId === ROOT_INSTANCE_ID) {
      return refuse("root_style_not_allowed");
    }
    if (
      instances.has(selection.instanceId) === false ||
      selection.values.some((id) => styleSourceIds.has(id) === false)
    ) {
      return refuse("operation_refused");
    }
  }

  // 8. new tokens only, at most 30
  let tokenCount = 0;
  for (const source of fragment.styleSources) {
    if (source.type !== "token") {
      continue;
    }
    // a name outside the importer's grammar: the closest reason is a style
    // the insert may not write
    if (tokenNameAllowed(source.name) === false) {
      return refuse("style_not_allowed", source.name);
    }
    if (context.existingTokens.has(source.name)) {
      return refuse("token_exists", source.name);
    }
    tokenCount += 1;
  }
  if (tokenCount > AGENT_MAX_NEW_TOKENS) {
    return refuse("too_many_tokens");
  }

  // 9. every media query is one of the site's breakpoints
  const projectBreakpoints = [...context.breakpoints.values()];
  const breakpointIds = new Set<string>();
  for (const breakpoint of fragment.breakpoints) {
    const matches = projectBreakpoints.some((existing: Breakpoint) =>
      equalMedia(breakpoint, existing)
    );
    if (matches === false) {
      return refuse("breakpoint_not_found");
    }
    breakpointIds.add(breakpoint.id);
  }

  // 10. every declaration
  for (const style of fragment.styles) {
    if (
      onlyKeys(style, STYLE_KEYS) === false ||
      styleSourceIds.has(style.styleSourceId) === false ||
      breakpointIds.has(style.breakpointId) === false
    ) {
      return refuse("operation_refused");
    }
    if (styleDeclarationAllowed(style.property, style.value) === false) {
      return refuse("style_not_allowed", style.property);
    }
    if (
      style.state !== undefined &&
      AGENT_STYLE_STATES.has(style.state) === false
    ) {
      return refuse("state_not_allowed");
    }
  }

  return {
    ok: true,
    value: {
      fragment,
      rootCount: fragment.children.filter((child) => child.type === "id")
        .length,
      elementCount: fragment.instances.length,
      tokenCount,
      droppedClassCount,
      skippedSelectorCount: skippedSelectors.length,
      classNamesByInstance,
    },
  };
};

/** An id no style source of the fragment has, from prefix-0 upwards. */
const freshSourceId = (fragment: WebstudioFragment, prefix: string) => {
  const taken = new Set(fragment.styleSources.map((source) => source.id));
  let index = 0;
  while (taken.has(`${prefix}-${index}`)) {
    index += 1;
  }
  return `${prefix}-${index}`;
};

/**
 * Token reuse (spec 2026-12-09, 4.1 with R-A1 and R-A7; plan A1-3 step 2),
 * after the whole check: a class name with no rule in this insert that is
 * exactly the name of one attachable token of the site puts that token on the
 * element, as a reference source upstream's insert maps to the token's id.
 * Every other name is dropped and counted, and listed when reportable. The
 * element's selection is its existing tokens in class order, then its new
 * tokens, then its local source.
 */
const attachExistingTokens = (
  checked: CheckedFragment,
  context: AgentFragmentContext
) => {
  const { fragment } = checked;
  const references = new Map<string, string>();
  const referenceIds: string[] = [];
  const droppedClassNames: string[] = [];
  const listed = new Set<string>();
  let attachedTokenCount = 0;
  let droppedClassCount = checked.droppedClassCount;
  const sourceById = new Map(
    fragment.styleSources.map((source) => [source.id, source])
  );
  for (const [instanceId, names] of checked.classNamesByInstance) {
    const selection = fragment.styleSourceSelections.find(
      (item) => item.instanceId === instanceId
    );
    const ownTokenNames = new Set(
      (selection?.values ?? []).flatMap((value) => {
        const source = sourceById.get(value);
        return source?.type === "token" ? [source.name] : [];
      })
    );
    const attached: string[] = [];
    for (const name of names) {
      // a name a rule of this insert made a token of on this element
      if (ownTokenNames.has(name)) {
        continue;
      }
      const existing = context.existingTokens.get(name);
      if (
        AGENT_ATTACHABLE_CLASS_NAME.test(name) &&
        existing?.id !== undefined &&
        existing.attachable
      ) {
        let referenceId = references.get(name);
        if (referenceId === undefined) {
          referenceId = freshSourceId(fragment, "agent-ref");
          references.set(name, referenceId);
          referenceIds.push(referenceId);
          fragment.styleSources.push({ type: "token", id: referenceId, name });
        }
        attached.push(referenceId);
        attachedTokenCount += 1;
        continue;
      }
      droppedClassCount += 1;
      if (
        AGENT_REPORTED_CLASS_NAME.test(name) &&
        listed.has(name) === false &&
        droppedClassNames.length < AGENT_REPORTED_CLASS_NAMES_MAX
      ) {
        listed.add(name);
        droppedClassNames.push(name);
      }
    }
    if (attached.length === 0) {
      continue;
    }
    if (selection === undefined) {
      fragment.styleSourceSelections.push({ instanceId, values: attached });
    } else {
      selection.values = [...attached, ...selection.values];
    }
  }
  if (referenceIds.length > 0) {
    fragment.referenceTokenIds = referenceIds;
  }
  return { attachedTokenCount, droppedClassCount, droppedClassNames };
};

/**
 * The image fix (spec 2026-12-09, 6 with R-A5; plan A1-3 step 3, P2, P3): an
 * Image given a height by this insert (its local source or one of the
 * insert's new tokens) and no width, inline size, object fit or aspect ratio
 * in any source it wears gets width: fit-content in its local source at each
 * breakpoint and state of that height, so it keeps its shape. A height that
 * reaches it only through one of the site's tokens adds nothing.
 */
const addImageWidthFixes = (
  fragment: WebstudioFragment,
  context: AgentFragmentContext
) => {
  const references = new Set(fragment.referenceTokenIds ?? []);
  const sourceById = new Map(
    fragment.styleSources.map((source) => [source.id, source])
  );
  for (const instance of fragment.instances) {
    if (instance.component !== IMAGE_HOLDER) {
      continue;
    }
    const selection = fragment.styleSourceSelections.find(
      (item) => item.instanceId === instance.id
    );
    if (selection === undefined) {
      continue;
    }
    const own = new Set(
      selection.values.filter((value) => references.has(value) === false)
    );
    const referencedBlocker = selection.values.some((value) => {
      if (references.has(value) === false) {
        return false;
      }
      const source = sourceById.get(value);
      return (
        source?.type === "token" &&
        context.existingTokens.get(source.name)?.setsImageWidth === true
      );
    });
    const ownStyles = fragment.styles.filter((style) =>
      own.has(style.styleSourceId)
    );
    if (
      referencedBlocker ||
      ownStyles.some((style) => IMAGE_FIX_BLOCKERS.has(style.property))
    ) {
      continue;
    }
    const triggers = new Map<
      string,
      { breakpointId: string; state?: string }
    >();
    for (const style of ownStyles) {
      if (triggersImageFix(style.property, style.value)) {
        triggers.set(JSON.stringify([style.breakpointId, style.state ?? ""]), {
          breakpointId: style.breakpointId,
          state: style.state,
        });
      }
    }
    if (triggers.size === 0) {
      continue;
    }
    let localId = selection.values.find(
      (value) => sourceById.get(value)?.type === "local"
    );
    if (localId === undefined) {
      localId = freshSourceId(fragment, "agent-local");
      const local = { type: "local" as const, id: localId };
      fragment.styleSources.push(local);
      sourceById.set(localId, local);
      selection.values = [...selection.values, localId];
    }
    for (const { breakpointId, state } of triggers.values()) {
      fragment.styles.push({
        styleSourceId: localId,
        breakpointId,
        property: "width",
        value: { type: "keyword", value: "fit-content" },
        ...(state === undefined ? {} : { state }),
      });
    }
  }
};

const knownTags: ReadonlySet<string> = new Set(tags);

/**
 * Start tags the importer drops silently (link, meta, base, custom
 * elements), for the result only (spec 13.4). A scan, not the importer's
 * tree, since the builder does not depend on parse5: approximate, and never
 * a security decision.
 */
const countDroppedTags = (html: string) => {
  const text = html
    .replace(/<!--[\s\S]*?(?:-->|$)/g, "")
    .replace(/<(script|style)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, "");
  let count = 0;
  for (const match of text.matchAll(/<([A-Za-z][A-Za-z0-9-]*)/g)) {
    const name = match[1].toLowerCase();
    if (
      knownTags.has(name) === false &&
      name !== "script" &&
      name !== "style"
    ) {
      count += 1;
    }
  }
  return count;
};

/** website_insert_html: HTML to the fragment to insert, or the first refusal. */
export const prepareAgentFragment = (
  html: string,
  context: AgentFragmentContext
): Answer<AgentPreparedFragment> => {
  // 1. size, in bytes of UTF-8 (13.7)
  if (
    typeof html !== "string" ||
    new TextEncoder().encode(html).length > AGENT_HTML_MAX_BYTES
  ) {
    return refuse("html_too_large");
  }
  // 2. the importer
  let imported: ReturnType<typeof generateFragmentFromHtml>;
  try {
    imported = generateFragmentFromHtml(html);
  } catch {
    return refuse("operation_refused");
  }
  const checked = checkAgentFragment(imported, context);
  if (checked.ok === false) {
    return checked;
  }
  // R-A7: references are added after the whole check, which refuses any
  // the input carried
  const { classNamesByInstance: _names, ...value } = checked.value;
  const attached = attachExistingTokens(checked.value, context);
  addImageWidthFixes(value.fragment, context);
  return {
    ok: true,
    value: {
      ...value,
      ...attached,
      droppedCount: countDroppedTags(html),
    },
  };
};
