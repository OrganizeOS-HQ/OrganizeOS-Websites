// OrganizeOS fork: the style value filter of the agent's writes (spec 13.2
// and its amendment B2 in the plan, OrganizeOS
// docs/superpowers/plans/2026-11-30-website-mcp-building-e1-fork-write-engine.md).
// A style value is a typed object, so it is judged by its structure, never by
// searching text: a parsed background-image url holds no "url(" text, and an
// unparsed value can hide one behind an escape. Every accepted value must
// also serialize to text that cannot leave its declaration, because the
// published stylesheet writes toValue's output as it is.
import * as csstree from "css-tree";
import { camelCaseProperty, parseCss } from "@webstudio-is/css-data";
import {
  hyphenateProperty,
  styleValue as styleValueSchema,
  toValue,
  type StyleValue,
} from "@webstudio-is/css-engine";
import type { StyleDecl } from "@webstudio-is/sdk";
import {
  AGENT_STYLE_STATES,
  IMAGE_FIX_BLOCKERS,
  IMAGE_HEIGHT_PROPERTIES,
  detailOf,
} from "./organizeos-agent-rules.server";

export const AGENT_CSS_FUNCTIONS: ReadonlySet<string> = new Set([
  // math
  "calc",
  "min",
  "max",
  "clamp",
  // colour
  "rgb",
  "rgba",
  "hsl",
  "hsla",
  "hwb",
  "lab",
  "lch",
  "oklab",
  "oklch",
  "color",
  "color-mix",
  // gradients
  "linear-gradient",
  "radial-gradient",
  "conic-gradient",
  "repeating-linear-gradient",
  "repeating-radial-gradient",
  "repeating-conic-gradient",
  // transforms
  "translate",
  "translatex",
  "translatey",
  "translatez",
  "translate3d",
  "scale",
  "scalex",
  "scaley",
  "scalez",
  "scale3d",
  "rotate",
  "rotatex",
  "rotatey",
  "rotatez",
  "rotate3d",
  "skew",
  "skewx",
  "skewy",
  "matrix",
  "matrix3d",
  "perspective",
  // filters
  "blur",
  "brightness",
  "contrast",
  "drop-shadow",
  "grayscale",
  "hue-rotate",
  "invert",
  "opacity",
  "saturate",
  "sepia",
  // timing
  "cubic-bezier",
  "steps",
  // grid
  "repeat",
  "minmax",
  "fit-content",
  // references
  "var",
]);

const KEYWORD = /^-?[A-Za-z][A-Za-z0-9-]*$/;
const UNIT = /^(?:number|[a-z%]{1,10})$/;
const VAR_NAME = /^[A-Za-z0-9_-]{1,200}$/;
// Plan amendment B2: a family name is plain words, so toValue's unescaped
// output cannot close the declaration.
const FONT_FAMILY = /^[A-Za-z0-9][A-Za-z0-9 _-]{0,99}$/;
const CAMEL_PROPERTY = /^[a-z][A-Za-z]{0,63}$/;
const CUSTOM_PROPERTY = /^--[A-Za-z0-9_-]{1,100}$/;
const COLOR_SPACES: ReadonlySet<string> = new Set([
  "hex",
  "srgb",
  "p3",
  "srgb-linear",
  "hsl",
  "hwb",
  "lab",
  "lch",
  "oklab",
  "oklch",
  "a98rgb",
  "prophoto",
  "rec2020",
  "xyz-d65",
  "xyz-d50",
]);
const MAX_TEXT_LENGTH = 4000;
const MAX_DEPTH = 16;

const CONTROL = /[\u0000-\u001f\u007f]/;
// B2: the characters that could end a value, a declaration or a rule, or
// start an at-rule, a tag or a comment, in the published stylesheet.
const SERIALIZED_REFUSED = /[{};<>\\@\u0000-\u001f\u007f]|\/\*|\*\//;

/**
 * Whether a quote opens a string that never closes. Backslashes are refused
 * before this runs, so a quote cannot be escaped and a plain scan is exact.
 */
const hasUnclosedString = (text: string) => {
  let index = 0;
  while (index < text.length) {
    const quote = text[index];
    if (quote === '"' || quote === "'") {
      const end = text.indexOf(quote, index + 1);
      if (end === -1) {
        return true;
      }
      index = end + 1;
    } else {
      index += 1;
    }
  }
  return false;
};

/** The unparsed rule: CSS value text with no URL, no unlisted function and no escape. */
export const unparsedTextAllowed = (text: string): boolean => {
  if (
    typeof text !== "string" ||
    text.length > MAX_TEXT_LENGTH ||
    CONTROL.test(text) ||
    text.includes("\\") ||
    text.includes("@") ||
    text.includes("<") ||
    // a comment opened in one value could swallow what the stylesheet
    // writes after it, and one closed could end another's
    text.includes("/*") ||
    text.includes("*/") ||
    hasUnclosedString(text)
  ) {
    return false;
  }
  const lower = text.toLowerCase();
  if (
    lower.includes("url(") ||
    lower.includes("image-set(") ||
    lower.includes("expression(")
  ) {
    return false;
  }
  let allowed = true;
  try {
    const ast = csstree.parse(text, {
      context: "value",
      onParseError: () => {
        allowed = false;
      },
    });
    csstree.walk(ast, (node) => {
      if (node.type === "Url") {
        allowed = false;
      } else if (
        node.type === "Function" &&
        AGENT_CSS_FUNCTIONS.has(node.name.toLowerCase()) === false
      ) {
        allowed = false;
      } else if (node.type === "Raw" && node.value.includes("(")) {
        allowed = false;
      }
    });
  } catch {
    return false;
  }
  return allowed;
};

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const structureAllowed = (value: StyleValue, depth: number): boolean => {
  if (depth > MAX_DEPTH || value === null || typeof value !== "object") {
    return false;
  }
  switch (value.type) {
    case "unit":
      return isFiniteNumber(value.value) && UNIT.test(value.unit);
    case "keyword":
      return typeof value.value === "string" && KEYWORD.test(value.value);
    case "rgb":
      return [value.r, value.g, value.b, value.alpha].every(isFiniteNumber);
    case "color":
      return (
        COLOR_SPACES.has(value.colorSpace) &&
        Array.isArray(value.components) &&
        value.components.length === 3 &&
        value.components.every(isFiniteNumber) &&
        (isFiniteNumber(value.alpha) ||
          (typeof value.alpha === "object" &&
            value.alpha?.type === "var" &&
            structureAllowed(value.alpha, depth + 1)))
      );
    case "fontFamily":
      return (
        Array.isArray(value.value) &&
        value.value.length > 0 &&
        value.value.length <= 20 &&
        value.value.every(
          (name) => typeof name === "string" && FONT_FAMILY.test(name)
        )
      );
    case "var":
      return (
        typeof value.value === "string" &&
        VAR_NAME.test(value.value) &&
        (value.fallback === undefined ||
          structureAllowed(value.fallback, depth + 1))
      );
    case "tuple":
    case "layers":
      return (
        Array.isArray(value.value) &&
        value.value.length <= 50 &&
        value.value.every((item) =>
          structureAllowed(item as StyleValue, depth + 1)
        )
      );
    case "shadow":
      return (
        (value.position === "inset" || value.position === "outset") &&
        value.offsetX !== undefined &&
        value.offsetY !== undefined &&
        [value.offsetX, value.offsetY, value.blur, value.spread, value.color]
          .filter((part) => part !== undefined)
          .every((part) => structureAllowed(part as StyleValue, depth + 1))
      );
    case "function":
      return (
        typeof value.name === "string" &&
        AGENT_CSS_FUNCTIONS.has(value.name.toLowerCase()) &&
        structureAllowed(value.args, depth + 1)
      );
    case "unparsed":
      return unparsedTextAllowed(value.value);
    default:
      // image, invalid, guaranteedInvalid, unset and anything unknown
      return false;
  }
};

const serializedText = (value: StyleValue): string | undefined => {
  try {
    return toValue(value);
  } catch {
    return undefined;
  }
};

/**
 * A style value an agent may write: the schema's shape, the structural
 * allowlist, and serialized text that holds none of `{ } ; < > \ @` or a
 * control character and passes the unparsed rule itself.
 */
export const styleValueAllowed = (value: StyleValue): boolean => {
  if (styleValueSchema.safeParse(value).success === false) {
    return false;
  }
  if (structureAllowed(value, 0) === false) {
    return false;
  }
  const text = serializedText(value);
  return (
    text !== undefined &&
    SERIALIZED_REFUSED.test(text) === false &&
    unparsedTextAllowed(text)
  );
};

export const stylePropertyAllowed = (property: string): boolean =>
  typeof property === "string" &&
  (CAMEL_PROPERTY.test(property) || CUSTOM_PROPERTY.test(property));

/**
 * A declaration an agent may write: its property and value are allowed, and
 * written as the published stylesheet writes it, it parses back as one rule
 * holding one declaration of that property (plan amendment B2).
 */
export const styleDeclarationAllowed = (
  property: string,
  value: StyleValue
): boolean => {
  if (stylePropertyAllowed(property) === false || !styleValueAllowed(value)) {
    return false;
  }
  const text = serializedText(value);
  if (text === undefined) {
    return false;
  }
  const cssProperty = property.startsWith("--")
    ? property
    : hyphenateProperty(property);
  // A sentinel rule after the declaration: whatever the value does, the
  // sentinel must come back exactly as written, as the second of two rules.
  const parse = { clean: true };
  try {
    const ast = csstree.parse(`a{${cssProperty}:${text}}b{c:d}`, {
      onParseError: () => {
        parse.clean = false;
      },
    });
    if (parse.clean === false || ast.type !== "StyleSheet") {
      return false;
    }
    const rules = ast.children.toArray();
    if (
      rules.length !== 2 ||
      rules[0].type !== "Rule" ||
      rules[1].type !== "Rule" ||
      csstree.generate(rules[1]) !== "b{c:d}"
    ) {
      return false;
    }
    const declarations = rules[0].block.children.toArray();
    return (
      declarations.length === 1 &&
      declarations[0].type === "Declaration" &&
      declarations[0].property === cssProperty
    );
  } catch {
    return false;
  }
};

/** website_set_styles: CSS declarations text to typed declarations, or a reason. */
export const parseAgentDeclarations = (
  css: string
):
  | { ok: true; declarations: Array<{ property: string; value: StyleValue }> }
  | {
      ok: false;
      reason: "css_not_allowed" | "style_not_allowed";
      detail?: string;
    } => {
  if (
    typeof css !== "string" ||
    css.length > MAX_TEXT_LENGTH ||
    /[{}@<\\]/.test(css)
  ) {
    return { ok: false, reason: "css_not_allowed" };
  }
  const parsed = parseCss(`.styles{${css}}`, new Map()).styles;
  if (parsed.length === 0) {
    return { ok: false, reason: "css_not_allowed" };
  }
  const declarations: Array<{ property: string; value: StyleValue }> = [];
  for (const declaration of parsed) {
    if (
      declaration.selector !== ".styles" ||
      declaration.breakpoint !== undefined ||
      declaration.state !== undefined
    ) {
      return { ok: false, reason: "css_not_allowed" };
    }
    const property = camelCaseProperty(declaration.property);
    if (styleDeclarationAllowed(property, declaration.value) === false) {
      const detail = detailOf(property);
      return detail === undefined
        ? { ok: false, reason: "style_not_allowed" }
        : { ok: false, reason: "style_not_allowed", detail };
    }
    declarations.push({ property, value: declaration.value });
  }
  return { ok: true, declarations };
};

// --- a person's tokens an agent may put on an element (token reuse plan) ----

/**
 * Owner decision R-A2 (OrganizeOS spec 2026-12-09, answered yes 2026-12-16): a
 * person's token whose image is one of this project's own assets may be put
 * on an element by an agent. One line to change; tests pin it.
 */
export const AGENT_ATTACH_ASSET_IMAGES = true;

/**
 * A copy of the value in which every image of one of this project's assets
 * is the keyword none, at any depth (layers, tuples, function arguments);
 * undefined past the depth bound.
 */
const withAssetImagesAsNone = (
  value: StyleValue,
  imageAssetIds: ReadonlySet<string>,
  depth: number
): StyleValue | undefined => {
  if (depth > MAX_DEPTH || value === null || typeof value !== "object") {
    return depth > MAX_DEPTH ? undefined : value;
  }
  if (
    value.type === "image" &&
    value.value?.type === "asset" &&
    typeof value.value.value === "string" &&
    imageAssetIds.has(value.value.value)
  ) {
    return { type: "keyword", value: "none" };
  }
  if (
    (value.type === "layers" || value.type === "tuple") &&
    Array.isArray(value.value)
  ) {
    const items: StyleValue[] = [];
    for (const item of value.value) {
      const next = withAssetImagesAsNone(
        item as StyleValue,
        imageAssetIds,
        depth + 1
      );
      if (next === undefined) {
        return;
      }
      items.push(next);
    }
    return { ...value, value: items } as StyleValue;
  }
  if (value.type === "function") {
    const args = withAssetImagesAsNone(value.args, imageAssetIds, depth + 1);
    return args === undefined ? undefined : { ...value, args };
  }
  return value;
};

/**
 * A declaration of a person's token an agent may put on an element (R-A3):
 * with the project's own asset images read as none while assetImages holds,
 * it passes styleDeclarationAllowed, the rule of the agent's own styles. A
 * url image, another project's asset, an unparsed url or image-set, an
 * unlisted function or a property outside the grammar fails as it fails there.
 */
export const declarationAttachable = (
  property: string,
  value: StyleValue,
  imageAssetIds: ReadonlySet<string>,
  options: { assetImages?: boolean } = {}
): boolean => {
  const assetImages = options.assetImages ?? AGENT_ATTACH_ASSET_IMAGES;
  const judged = assetImages
    ? withAssetImagesAsNone(value, imageAssetIds, 0)
    : value;
  return judged !== undefined && styleDeclarationAllowed(property, judged);
};

/**
 * Every declaration of the token, at every breakpoint and state, is
 * attachable, and its state is one an agent may write (plan amendment P1).
 * A token with no declarations is attachable.
 */
export const tokenAttachable = (
  tokenId: string,
  styles: Iterable<StyleDecl>,
  imageAssetIds: ReadonlySet<string>,
  options: { assetImages?: boolean } = {}
): boolean => {
  for (const style of styles) {
    if (style.styleSourceId !== tokenId) {
      continue;
    }
    if (
      style.state !== undefined &&
      AGENT_STYLE_STATES.has(style.state) === false
    ) {
      return false;
    }
    if (
      declarationAttachable(
        style.property,
        style.value,
        imageAssetIds,
        options
      ) === false
    ) {
      return false;
    }
  }
  return true;
};

/**
 * Whether any declaration of these sources, at any breakpoint and state,
 * blocks the image fix: a width or inline size (R-A5), or an object fit or
 * aspect ratio (plan amendment P2).
 */
export const declaresImageWidth = (
  sourceIds: ReadonlySet<string>,
  styles: Iterable<StyleDecl>,
  /**
   * The image's own local source: a width: fit-content there is the fix
   * itself, at another breakpoint or state, and blocks nothing.
   */
  ownLocalId?: string
): boolean => {
  for (const style of styles) {
    if (
      sourceIds.has(style.styleSourceId) &&
      IMAGE_FIX_BLOCKERS.has(style.property) &&
      (style.styleSourceId === ownLocalId &&
        style.property === "width" &&
        isFitContent(style.value)) === false
    ) {
      return true;
    }
  }
  return false;
};

/** The keyword fit-content, the value the image fix writes. */
export const isFitContent = (value: StyleValue): boolean =>
  value?.type === "keyword" && value.value.toLowerCase() === "fit-content";

/**
 * A declaration that triggers the image fix: a height or block size (P3)
 * whose value is not the keyword auto, which leaves the shape to the image.
 */
export const triggersImageFix = (
  property: string,
  value: StyleValue
): boolean =>
  IMAGE_HEIGHT_PROPERTIES.has(property) &&
  (value?.type === "keyword" && value.value.toLowerCase() === "auto") === false;
