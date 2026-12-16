// OrganizeOS fork: the allowlists the agent's write filters share
// (organizeos-agent-fragment.server.ts, organizeos-agent-payload.server.ts).
// Pure data and predicates, no I/O. Spec: OrganizeOS
// docs/superpowers/specs/2026-11-30-website-mcp-building-tools-design.md,
// section 13; plan 2026-11-30-website-mcp-building-e1-fork-write-engine.md,
// "Settled here" and its amendments. Every list is an allowlist: a name, tag,
// component or value it does not hold is refused.
import { isPlatformServedPath } from "@organizeos/site-components/platform-paths";
import {
  blockComponent,
  collectionComponent,
  elementComponent,
  type DataSources,
  type Instance,
  type Prop,
  type Props,
} from "@webstudio-is/sdk";

export const AGENT_TRANSACTION_PREFIX = "organizeos-agent:";
export const AGENT_BUSY_WINDOW_MS = 120_000; // decision 13.9-2
export const AGENT_HTML_MAX_BYTES = 24_000; // 13.7
export const AGENT_MAX_INSTANCES = 400;
export const AGENT_MAX_DEPTH = 30;
export const AGENT_MAX_NEW_TOKENS = 30; // decision 13.9-6
export const AGENT_TEXT_PREVIEW_LENGTH = 80;
/** website_attach_token: elements per call (token reuse plan, Settled 4). */
export const AGENT_ATTACH_MAX_ELEMENTS = 50;
/**
 * A class name an insert may resolve to one of the site's tokens (token
 * reuse plan, Settled 2): no dot, so a compound name is only ever a new rule.
 */
export const AGENT_ATTACHABLE_CLASS_NAME = /^[A-Za-z_-][A-Za-z0-9_-]{0,63}$/;
/** A dropped class name the insert's result may echo (spec 2026-12-09, 5). */
export const AGENT_REPORTED_CLASS_NAME = /^[A-Za-z0-9_-]{1,64}$/;
export const AGENT_REPORTED_CLASS_NAMES_MAX = 20;
/** An image's width, in a source it wears: the image fix adds none. */
export const IMAGE_WIDTH_PROPERTIES: ReadonlySet<string> = new Set([
  "width",
  "inlineSize",
]);
/**
 * Any of these in a source an image wears, or in the write, blocks the image
 * fix: its width, and the crop a person chose (plan amendment P2).
 */
export const IMAGE_FIX_BLOCKERS: ReadonlySet<string> = new Set([
  ...IMAGE_WIDTH_PROPERTIES,
  "objectFit",
  "aspectRatio",
]);
/** A height that triggers the image fix (plan amendment P3: no min or max). */
export const IMAGE_HEIGHT_PROPERTIES: ReadonlySet<string> = new Set([
  "height",
  "blockSize",
]);
/**
 * The refusal reasons of the endpoint contract (plan, "Error codes"), with
 * the two its amendments add: element_holds_code (B10) and
 * parent_holds_text (B12), and the two of the token reuse plan
 * (OrganizeOS docs/superpowers/plans/2026-12-09-website-mcp-token-reuse-and-image-fix.md):
 * token_not_allowed (a token an agent may not put on an element, detail its
 * id) and token_not_detachable (an element an agent may not take a token off,
 * detail its id; "Detach, narrowed" and its review D1 to D5).
 */
export const AGENT_REFUSAL_REASONS = [
  "html_too_large",
  "tag_not_allowed",
  "style_block_not_allowed",
  "attribute_not_allowed",
  "attribute_value_not_allowed",
  "link_not_allowed",
  "image_source_not_allowed",
  "image_not_found",
  "style_not_allowed",
  "state_not_allowed",
  "css_not_allowed",
  "root_style_not_allowed",
  "token_exists",
  "too_many_tokens",
  "token_not_allowed",
  "token_not_detachable",
  "breakpoint_not_found",
  "too_many_elements",
  "too_deep",
  "data_not_allowed",
  "element_not_editable",
  "element_has_children",
  "element_holds_data",
  "element_holds_code",
  "parent_holds_text",
  "path_not_allowed",
  "path_taken",
  "change_not_allowed",
  "value_not_saved",
  "operation_refused",
  "nothing_to_restore",
  "draft_changed",
  "restore_refused",
] as const;
export type AgentRefusalReason = (typeof AGENT_REFUSAL_REASONS)[number];

/** A filter's refusal: the reason, and a name when one helps (never a value). */
export type AgentRefusal = {
  reason: AgentRefusalReason;
  detail?: string;
};

/** No attribute value an agent writes is longer (the contract's set limit). */
export const AGENT_ATTRIBUTE_MAX_LENGTH = 2000;

export const AGENT_INSERTABLE_TAGS: ReadonlySet<string> = new Set([
  "section",
  "header",
  "footer",
  "nav",
  "main",
  "article",
  "aside",
  "div",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "p",
  "span",
  "a",
  "strong",
  "em",
  "b",
  "i",
  "u",
  "s",
  "small",
  "sup",
  "sub",
  "br",
  "blockquote",
  "code",
  "pre",
  "ul",
  "ol",
  "li",
  "dl",
  "dt",
  "dd",
  "figure",
  "figcaption",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "caption",
  "button",
  "hr",
  "details",
  "summary",
]);

/** The holder name of the Image component (what the importer makes of img). */
export const IMAGE_HOLDER = "Image";

export const AGENT_GLOBAL_ATTRIBUTES: ReadonlySet<string> = new Set([
  "id",
  "class",
  "title",
  "lang",
  "dir",
  "role",
  "hidden",
  "tabindex",
]);

const ARIA_ATTRIBUTE = /^aria-[a-z]{2,30}$/;

export const AGENT_TAG_ATTRIBUTES: ReadonlyMap<
  string,
  ReadonlySet<string>
> = new Map([
  ["a", new Set(["href", "target", "rel"])],
  [IMAGE_HOLDER, new Set(["alt", "width", "height", "loading", "src"])],
  ["td", new Set(["colspan", "rowspan", "scope"])],
  ["th", new Set(["colspan", "rowspan", "scope"])],
  ["ol", new Set(["start", "reversed", "type"])],
  ["li", new Set(["value"])],
  ["details", new Set(["open"])],
]);

/**
 * The type the importer gives each allowlisted attribute (pinned by
 * organizeos-agent-importer.server.test.ts): key `holder:name`, or `*:name`
 * for every holder. `aria-*` is typed per name by the importer, so it is not
 * here (see attributeValueAllowed).
 */
export const AGENT_ATTRIBUTE_TYPES: ReadonlyMap<
  string,
  "string" | "number" | "boolean"
> = new Map([
  ["*:id", "string"],
  ["*:class", "string"],
  ["*:title", "string"],
  ["*:lang", "string"],
  ["*:dir", "string"],
  ["*:role", "string"],
  ["*:hidden", "boolean"],
  ["*:tabindex", "number"],
  ["a:href", "string"],
  ["a:target", "string"],
  ["a:rel", "string"],
  ["Image:src", "string"],
  ["Image:alt", "string"],
  ["Image:width", "number"],
  ["Image:height", "number"],
  ["Image:loading", "string"],
  ["td:colspan", "number"],
  ["td:rowspan", "number"],
  ["td:scope", "string"],
  ["th:colspan", "number"],
  ["th:rowspan", "number"],
  ["th:scope", "string"],
  ["ol:start", "number"],
  ["ol:reversed", "boolean"],
  ["ol:type", "string"],
  ["li:value", "number"],
  ["details:open", "boolean"],
]);

/** Image props the runtime sets from the asset beside `src` (props.ts getMediaAssetPropNames). */
export const AGENT_IMAGE_ASSET_PROPS: ReadonlySet<string> = new Set([
  "width",
  "height",
  "alt",
]);

export const AGENT_TEXT_TAGS: ReadonlySet<string> = new Set([
  "label",
  "time",
  "mark",
  "address",
]);
export const AGENT_TEXT_COMPONENTS: ReadonlySet<string> = new Set([
  "Text",
  "Heading",
  "Box",
]);

/**
 * Components with no code and no data of their own: moving one changes only
 * where it shows. Anything else (an embed, a head component, a video player,
 * a block, a form, a slot, an unknown component) counts as code for a move
 * (plan amendment B10).
 */
const AGENT_INERT_COMPONENTS: ReadonlySet<string> = new Set([
  IMAGE_HOLDER,
  "Box",
  "Text",
  "Heading",
  "Paragraph",
  "Link",
  "RichTextLink",
  "Span",
  "Bold",
  "Italic",
  "Superscript",
  "Subscript",
  "Blockquote",
  "List",
  "ListItem",
  "Separator",
  "CodeText",
  "Button",
  "Time",
  "Label",
]);

export const AGENT_STYLE_STATES: ReadonlySet<string> = new Set([
  ":hover",
  ":focus",
  ":focus-visible",
  ":focus-within",
  ":active",
  ":visited",
  "::before",
  "::after",
]);

export const AGENT_RESERVED_PATH_SEGMENTS: ReadonlySet<string> = new Set([
  "s",
  "build",
  "assets",
  "api",
]);

const DATA_PROP_TYPES: ReadonlySet<string> = new Set([
  "expression",
  "parameter",
  "resource",
  "action",
  "animationAction",
]);

/** Prop types a person's binding does not use: an agent may change these. */
export const AGENT_PLAIN_PROP_TYPES: ReadonlySet<string> = new Set([
  "string",
  "number",
  "boolean",
  "asset",
]);

const INSTANCE_KEYS: ReadonlySet<string> = new Set([
  "type",
  "id",
  "component",
  "tag",
  "children",
]);

/** The keys of a record whose value is not undefined (a patch may leave one). */
export const definedKeys = (record: object): string[] =>
  Object.entries(record)
    .filter(([, value]) => value !== undefined)
    .map(([key]) => key);

/** "Image" for the Image component, the tag for ws:element, undefined otherwise. */
export const holderOf = (
  instance: Pick<Instance, "component" | "tag">
): string | undefined => {
  if (instance.component === IMAGE_HOLDER) {
    return instance.tag === undefined ? IMAGE_HOLDER : undefined;
  }
  if (
    instance.component === elementComponent &&
    typeof instance.tag === "string"
  ) {
    return instance.tag;
  }
  return undefined;
};

const childrenArePlain = (instance: Instance) =>
  Array.isArray(instance.children) &&
  instance.children.every(
    (child) =>
      (child.type === "id" && typeof child.value === "string") ||
      (child.type === "text" && typeof child.value === "string")
  );

export const isInsertableInstance = (instance: Instance): boolean => {
  if (
    instance === null ||
    typeof instance !== "object" ||
    instance.type !== "instance" ||
    typeof instance.id !== "string"
  ) {
    return false;
  }
  if (definedKeys(instance).some((key) => INSTANCE_KEYS.has(key) === false)) {
    return false;
  }
  const holder = holderOf(instance);
  if (holder === undefined) {
    return false;
  }
  if (holder !== IMAGE_HOLDER && AGENT_INSERTABLE_TAGS.has(holder) === false) {
    return false;
  }
  if (AGENT_CHILDLESS_HOLDERS.has(holder) && instance.children.length > 0) {
    return false;
  }
  return childrenArePlain(instance);
};

/** Holders that render no children: void elements, and the Image component. */
export const AGENT_CHILDLESS_HOLDERS: ReadonlySet<string> = new Set([
  "br",
  "hr",
  IMAGE_HOLDER,
]);

const tagAttributes = (holder: string) => AGENT_TAG_ATTRIBUTES.get(holder);

const holderIsInsertable = (holder: string) =>
  holder === IMAGE_HOLDER || AGENT_INSERTABLE_TAGS.has(holder);

export const attributeAllowed = (holder: string, name: string): boolean => {
  if (holderIsInsertable(holder) === false) {
    return false;
  }
  if (AGENT_GLOBAL_ATTRIBUTES.has(name) || ARIA_ATTRIBUTE.test(name)) {
    return true;
  }
  return tagAttributes(holder)?.has(name) ?? false;
};

const TARGETS: ReadonlySet<string> = new Set([
  "_blank",
  "_self",
  "_parent",
  "_top",
]);
const LOADING: ReadonlySet<string> = new Set(["lazy", "eager"]);
const REL_TOKENS: ReadonlySet<string> = new Set([
  "noopener",
  "noreferrer",
  "nofollow",
  "external",
  "ugc",
  "sponsored",
]);
const ID_VALUE = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/; // plan amendment B10
const CLASS_NAME = /^-?[A-Za-z_][A-Za-z0-9_-]{0,99}$/;

// Tab, line feed and carriage return are text in an attribute; anything else
// below U+0020 and U+007F has no use in one.
const hasControlCharacter = (value: string) =>
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value);

export const expectedAttributeType = (holder: string, name: string) =>
  AGENT_ATTRIBUTE_TYPES.get(`${holder}:${name}`) ??
  AGENT_ATTRIBUTE_TYPES.get(`*:${name}`);

/** The prop's type and value for an allowlisted attribute: type, target, loading, id, class. */
export const attributeValueAllowed = (
  holder: string,
  name: string,
  prop: Prop
): boolean => {
  if (attributeAllowed(holder, name) === false || prop.name !== name) {
    return false;
  }
  const expected = ARIA_ATTRIBUTE.test(name)
    ? undefined
    : expectedAttributeType(holder, name);
  if (ARIA_ATTRIBUTE.test(name) === false && expected === undefined) {
    return false;
  }
  if (expected !== undefined && prop.type !== expected) {
    return false;
  }
  if (prop.type === "string") {
    if (
      typeof prop.value !== "string" ||
      prop.value.length > AGENT_ATTRIBUTE_MAX_LENGTH ||
      hasControlCharacter(prop.value)
    ) {
      return false;
    }
  } else if (prop.type === "number") {
    if (
      typeof prop.value !== "number" ||
      Number.isFinite(prop.value) === false
    ) {
      return false;
    }
  } else if (prop.type === "boolean") {
    if (typeof prop.value !== "boolean") {
      return false;
    }
  } else {
    return false;
  }
  if (name === "target") {
    return TARGETS.has(prop.value as string);
  }
  if (name === "loading") {
    return LOADING.has(prop.value as string);
  }
  if (name === "id") {
    return ID_VALUE.test(prop.value as string);
  }
  if (name === "rel") {
    const tokens = (prop.value as string).split(/\s+/).filter(Boolean);
    return tokens.length > 0 && tokens.every((token) => REL_TOKENS.has(token));
  }
  if (name === "class") {
    const names = (prop.value as string).split(" ").filter(Boolean);
    return names.length > 0 && names.every((name) => CLASS_NAME.test(name));
  }
  return true;
};

// What the importer names a token: class names joined with "." (a compound
// selector) and "__" (a nested one). A name outside this grammar is refused,
// so no new token carries markup or selector text into the builder.
const TOKEN_NAME = /^[A-Za-z][A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]+)*$/;

export const tokenNameAllowed = (name: string): boolean =>
  typeof name === "string" && name.length <= 64 && TOKEN_NAME.test(name);

const SCHEME = /^([A-Za-z][A-Za-z0-9+.-]*):/;
const HREF_SCHEMES: ReadonlySet<string> = new Set([
  "http",
  "https",
  "mailto",
  "tel",
]);

/** The link rule (spec 13.1), narrower than urlMayRun. */
export const hrefAllowed = (value: string): boolean => {
  if (
    typeof value !== "string" ||
    value.length < 1 ||
    value.length > 2048 ||
    /[\u0000-\u001f\u007f\\]/.test(value) ||
    value !== value.trim()
  ) {
    return false;
  }
  if (value.startsWith("#")) {
    return true;
  }
  if (value.startsWith("/")) {
    return value[1] !== "/";
  }
  const scheme = SCHEME.exec(value)?.[1]?.toLowerCase();
  if (scheme === undefined || HREF_SCHEMES.has(scheme) === false) {
    return false;
  }
  if (scheme === "http" || scheme === "https") {
    try {
      return new URL(value).host !== "";
    } catch {
      return false;
    }
  }
  return true;
};

const ASSET_SOURCE = /^asset:([A-Za-z0-9_-]{1,64})$/;

/** The id of "asset:<id>", else undefined (spec 13.1). */
export const parseAssetSource = (value: string): string | undefined =>
  typeof value === "string" ? ASSET_SOURCE.exec(value)?.[1] : undefined;

const PAGE_PATH = /^\/[a-z0-9-]+(\/[a-z0-9-]+)*$/;

/**
 * A page path the tools may write: the static grammar, at most 200
 * characters, not under a reserved first segment, and not a path the
 * platform serves on an org's host (plan amendment B6). Pass the full path,
 * folder slugs included.
 */
export const pagePathAllowed = (path: string): boolean => {
  if (
    typeof path !== "string" ||
    path.length > 200 ||
    PAGE_PATH.test(path) === false
  ) {
    return false;
  }
  const first = path.split("/")[1];
  if (AGENT_RESERVED_PATH_SEGMENTS.has(first)) {
    return false;
  }
  return isPlatformServedPath(path) === false;
};

/** A page title or description stored as an expression: one JSON string literal, nothing else. */
export const isStaticExpressionText = (
  expression: string | undefined
): boolean => {
  if (
    typeof expression !== "string" ||
    expression.length < 2 ||
    expression.startsWith('"') === false ||
    expression.endsWith('"') === false
  ) {
    return false;
  }
  try {
    return typeof JSON.parse(expression) === "string";
  } catch {
    return false;
  }
};

/** website_set_text: an element whose children are all text (spec 13.3, plan open point 6). */
export const textReplaceable = (instance: Instance): boolean => {
  const holder = holderOf(instance);
  const allowed =
    (holder !== undefined &&
      holder !== IMAGE_HOLDER &&
      (AGENT_INSERTABLE_TAGS.has(holder) || AGENT_TEXT_TAGS.has(holder))) ||
    (instance.component !== elementComponent &&
      AGENT_TEXT_COMPONENTS.has(instance.component));
  return (
    allowed &&
    Array.isArray(instance.children) &&
    instance.children.every(
      (child) => child.type === "text" && typeof child.value === "string"
    )
  );
};

type DataIndex = {
  dataPropHolders: ReadonlySet<string>;
  scopes: ReadonlySet<string>;
};

// One index per props and data sources map, so a check over many instances
// stays linear (the maps are immutable state, so a cache cannot go stale).
const dataIndexes = new WeakMap<object, WeakMap<object, DataIndex>>();
const emptyKey = {};

const dataIndexOf = (state: {
  props?: Props;
  dataSources?: DataSources;
}): DataIndex => {
  const propsKey = state.props ?? emptyKey;
  const sourcesKey = state.dataSources ?? emptyKey;
  let byProps = dataIndexes.get(propsKey);
  if (byProps === undefined) {
    byProps = new WeakMap();
    dataIndexes.set(propsKey, byProps);
  }
  let index = byProps.get(sourcesKey);
  if (index === undefined) {
    const dataPropHolders = new Set<string>();
    for (const prop of state.props?.values() ?? []) {
      if (DATA_PROP_TYPES.has(prop.type)) {
        dataPropHolders.add(prop.instanceId);
      }
    }
    const scopes = new Set<string>();
    for (const dataSource of state.dataSources?.values() ?? []) {
      if (dataSource.scopeInstanceId !== undefined) {
        scopes.add(dataSource.scopeInstanceId);
      }
    }
    index = { dataPropHolders, scopes };
    byProps.set(sourcesKey, index);
  }
  return index;
};

/** An element that holds data (decision 13.9-5): only a person removes or changes it. */
export const holdsData = (
  instance: Instance,
  state: { props?: Props; dataSources?: DataSources }
): boolean => {
  const { component } = instance;
  if (
    component === collectionComponent ||
    component === blockComponent ||
    component.endsWith("Form") ||
    component.startsWith("@organizeos/site-components:")
  ) {
    return true;
  }
  if (instance.children.some((child) => child.type === "expression")) {
    return true;
  }
  const index = dataIndexOf(state);
  return (
    index.dataPropHolders.has(instance.id) || index.scopes.has(instance.id)
  );
};

/** Whether this one instance is anything but an inert element (plan amendment B10). */
export const holdsCode = (instance: Instance): boolean => {
  const holder = holderOf(instance);
  if (holder !== undefined) {
    return (
      holder !== IMAGE_HOLDER &&
      AGENT_INSERTABLE_TAGS.has(holder) === false &&
      AGENT_TEXT_TAGS.has(holder) === false
    );
  }
  return (
    instance.component === elementComponent ||
    AGENT_INERT_COMPONENTS.has(instance.component) === false
  );
};

const DETAIL = /^[A-Za-z0-9:_.-]{1,64}$/;

/** A refusal's detail: a name matching the contract's pattern, else nothing. */
export const detailOf = (value: string): string | undefined =>
  typeof value === "string" && DETAIL.test(value) ? value : undefined;
