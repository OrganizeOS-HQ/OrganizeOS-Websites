import { describe, expect, test } from "vitest";
import type { ImageValue, StyleValue } from "@webstudio-is/css-engine";
import type { StyleDecl } from "@webstudio-is/sdk";
import {
  AGENT_ATTACH_ASSET_IMAGES,
  AGENT_CSS_FUNCTIONS,
  declarationAttachable,
  declaresImageWidth,
  isFitContent,
  tokenAttachable,
  triggersImageFix,
  parseAgentDeclarations,
  styleDeclarationAllowed,
  stylePropertyAllowed,
  styleValueAllowed,
  unparsedTextAllowed,
} from "./organizeos-agent-styles.server";

const unparsed = (value: string) => ({ type: "unparsed" as const, value });
const px = (value: number) => ({
  type: "unit" as const,
  unit: "px" as const,
  value,
});

describe("styleValueAllowed", () => {
  test("accepts the typed values a landing section uses", () => {
    const values: StyleValue[] = [
      px(8),
      { type: "unit", unit: "%", value: 50 },
      { type: "unit", unit: "number", value: 1.5 },
      { type: "keyword", value: "auto" },
      { type: "keyword", value: "-webkit-box" },
      { type: "rgb", r: 0, g: 10, b: 20, alpha: 0.5 },
      {
        type: "color",
        colorSpace: "hex",
        components: [0.1, 0.2, 0.3],
        alpha: 1,
      },
      {
        type: "color",
        colorSpace: "oklch",
        components: [0.5, 0.1, 200],
        alpha: { type: "var", value: "alpha" },
      },
      { type: "fontFamily", value: ["Inter", "Open Sans", "sans-serif"] },
      { type: "var", value: "brand-color", fallback: unparsed("red") },
      { type: "var", value: "gap", fallback: px(4) },
      {
        type: "tuple",
        value: [px(1), { type: "keyword", value: "solid" }],
      },
      {
        type: "layers",
        value: [
          unparsed("linear-gradient(90deg,rgb(0 0 0 / 50%),transparent)"),
          unparsed("radial-gradient(circle,red,blue)"),
        ],
      },
      {
        type: "layers",
        value: [
          {
            type: "shadow",
            position: "outset",
            offsetX: px(0),
            offsetY: px(1),
            blur: px(2),
            spread: px(0),
            color: { type: "rgb", r: 0, g: 0, b: 0, alpha: 0.5 },
          },
        ],
      },
      {
        type: "tuple",
        value: [
          {
            type: "function",
            name: "translateX",
            args: { type: "layers", value: [px(1)] },
          },
        ],
      },
      {
        type: "function",
        name: "blur",
        args: { type: "tuple", value: [px(2)] },
      },
    ];
    for (const value of values) {
      expect(styleValueAllowed(value)).toBe(true);
    }
  });

  test("refuses an image value of either kind, alone and inside layers and tuple", () => {
    const images: StyleValue[] = [
      { type: "image", value: { type: "url", url: "https://x" } },
      { type: "image", value: { type: "asset", value: "a" } },
    ];
    for (const image of images) {
      expect(styleValueAllowed(image)).toBe(false);
      expect(
        styleValueAllowed({ type: "layers", value: [image as never] })
      ).toBe(false);
      expect(
        styleValueAllowed({ type: "tuple", value: [image as never] })
      ).toBe(false);
    }
  });

  test("refuses invalid, guaranteedInvalid and unset values", () => {
    expect(styleValueAllowed({ type: "invalid", value: "red" })).toBe(false);
    expect(styleValueAllowed({ type: "guaranteedInvalid" })).toBe(false);
    expect(styleValueAllowed({ type: "unset", value: "" })).toBe(false);
    expect(
      styleValueAllowed({
        type: "layers",
        value: [{ type: "invalid", value: "x" }],
      })
    ).toBe(false);
  });

  test("refuses an unparsed value with a url however it is written", () => {
    for (const text of [
      "url(https://x)",
      "URL(x)",
      "\\75rl(https://x)",
      "u\\rl(x)",
      'image-set("a.png" 1x)',
      "-webkit-image-set(x)",
      "expression(alert(1))",
      '@import "x"',
      "var(--a, url(x))",
      'url("x")',
      "cross-fade(red, blue)",
      "element(#x)",
    ]) {
      expect(unparsedTextAllowed(text)).toBe(false);
      expect(styleValueAllowed(unparsed(text))).toBe(false);
    }
  });

  test("refuses a function outside the list, typed or unparsed", () => {
    expect(
      styleValueAllowed({
        type: "function",
        name: "url",
        args: unparsed("x"),
      })
    ).toBe(false);
    expect(
      styleValueAllowed({
        type: "function",
        name: "image",
        args: unparsed("red"),
      })
    ).toBe(false);
    for (const text of [
      "attr(data-x)",
      "env(safe-area-inset-top)",
      "paint(x)",
      "element(#x)",
      "src(x)",
      "image(red)",
    ]) {
      expect(styleValueAllowed(unparsed(text))).toBe(false);
    }
  });

  test("accepts listed functions in unparsed text", () => {
    for (const text of [
      "calc(100% - 2rem)",
      "clamp(1rem, 2vw, 3rem)",
      "linear-gradient(90deg, rgb(0 0 0 / 50%), transparent)",
      "repeat(3, minmax(0, 1fr))",
      "var(--gap, 1rem)",
      "min(10px, 5vw) max(1px, 2px)",
      '"quoted text"',
      "1px solid #fff",
    ]) {
      expect(unparsedTextAllowed(text)).toBe(true);
    }
  });

  test("refuses control characters, a backslash, an at sign, angle brackets and braces in unparsed text", () => {
    for (const text of [
      "red\u0000",
      "red\n",
      "red\u007f",
      "a\\b",
      "@x",
      "<x>",
      "a > b",
      "red}a{color:red",
      "red;color:blue",
    ]) {
      expect(styleValueAllowed(unparsed(text))).toBe(false);
    }
  });

  test("a keyword with a parenthesis or a var with a bad name is refused", () => {
    expect(styleValueAllowed({ type: "keyword", value: "url(x)" })).toBe(false);
    expect(styleValueAllowed({ type: "keyword", value: "red;x" })).toBe(false);
    expect(styleValueAllowed({ type: "keyword", value: "1px" })).toBe(false);
    expect(styleValueAllowed({ type: "var", value: "a)" })).toBe(false);
    expect(styleValueAllowed({ type: "var", value: "a, url(x)" })).toBe(false);
    expect(
      styleValueAllowed({
        type: "var",
        value: "a",
        fallback: unparsed("url(x)"),
      })
    ).toBe(false);
  });

  test("a font family name is letters, digits, spaces, underscores and hyphens only", () => {
    for (const name of [
      "x}a[href*=donate]{display:none}",
      'x"y',
      "x;y",
      "a\\7d b",
      "",
      " lead",
      "a".repeat(101),
      "x(y)",
    ]) {
      expect(styleValueAllowed({ type: "fontFamily", value: [name] })).toBe(
        false
      );
    }
    expect(styleValueAllowed({ type: "fontFamily", value: [] })).toBe(false);
  });

  test("numbers are finite, units are names, and colour spaces are the schema's", () => {
    expect(styleValueAllowed({ type: "unit", unit: "px", value: NaN })).toBe(
      false
    );
    expect(
      styleValueAllowed({ type: "unit", unit: "px", value: Infinity })
    ).toBe(false);
    expect(
      styleValueAllowed({
        type: "unit",
        unit: "px;}a{color:red" as "px",
        value: 1,
      })
    ).toBe(false);
    expect(
      styleValueAllowed({ type: "rgb", r: NaN, g: 0, b: 0, alpha: 1 })
    ).toBe(false);
    expect(
      styleValueAllowed({
        type: "color",
        colorSpace: "evil}a{" as "hex",
        components: [0, 0, 0],
        alpha: 1,
      })
    ).toBe(false);
    expect(
      styleValueAllowed({
        type: "shadow",
        position: "outset",
        offsetX: px(1),
        offsetY: unparsed("url(x)") as never,
      })
    ).toBe(false);
    expect(styleValueAllowed({ type: "nope" } as unknown as StyleValue)).toBe(
      false
    );
  });
});

describe("styleDeclarationAllowed", () => {
  test("a custom property is held to the same rule, whatever its type", () => {
    expect(styleDeclarationAllowed("--hero", unparsed("url(x)"))).toBe(false);
    expect(
      styleDeclarationAllowed("--hero", {
        type: "var",
        value: "b",
        fallback: unparsed("url(x)"),
      })
    ).toBe(false);
    expect(
      styleDeclarationAllowed("--gap", { type: "unit", unit: "rem", value: 1 })
    ).toBe(true);
    expect(styleDeclarationAllowed("--gap", unparsed("1rem"))).toBe(true);
  });

  test("the serialization guard: no value can leave its declaration", () => {
    expect(
      styleDeclarationAllowed("fontFamily", {
        type: "fontFamily",
        value: ["x}a[href*=donate]{display:none}"],
      })
    ).toBe(false);
    expect(
      styleDeclarationAllowed("color", { type: "keyword", value: "red" })
    ).toBe(true);
    expect(
      styleDeclarationAllowed("transform", {
        type: "tuple",
        value: [
          {
            type: "function",
            name: "rotate",
            args: {
              type: "layers",
              value: [{ type: "unit", unit: "deg", value: 3 }],
            },
          },
        ],
      })
    ).toBe(true);
  });

  test("refuses a property name outside the grammar", () => {
    expect(
      styleDeclarationAllowed("MozBinding", { type: "keyword", value: "none" })
    ).toBe(false);
    expect(
      styleDeclarationAllowed("color;x", { type: "keyword", value: "red" })
    ).toBe(false);
  });
});

describe("stylePropertyAllowed", () => {
  test("a camelCase property or a custom property", () => {
    expect(stylePropertyAllowed("backgroundColor")).toBe(true);
    expect(stylePropertyAllowed("--brand")).toBe(true);
    expect(stylePropertyAllowed("--brand_2-x")).toBe(true);
    for (const property of [
      "background-color",
      "MozBinding",
      "-moz-binding",
      "--",
      "--a b",
      "color:red",
      "a".repeat(65),
      `--${"a".repeat(101)}`,
      "",
    ]) {
      expect(stylePropertyAllowed(property)).toBe(false);
    }
  });
});

describe("parseAgentDeclarations", () => {
  test("accepts declarations and refuses everything else", () => {
    const parsed = parseAgentDeclarations("color: red; padding: 8px 16px");
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.declarations.map((decl) => decl.property)).toEqual([
        "color",
        "paddingTop",
        "paddingRight",
        "paddingBottom",
        "paddingLeft",
      ]);
    }
    expect(parseAgentDeclarations("color: red} :root{--x: 1px")).toEqual({
      ok: false,
      reason: "css_not_allowed",
    });
    expect(parseAgentDeclarations("@import url(x)")).toEqual({
      ok: false,
      reason: "css_not_allowed",
    });
    expect(parseAgentDeclarations("color: red</style><script>")).toEqual({
      ok: false,
      reason: "css_not_allowed",
    });
    expect(parseAgentDeclarations("color: \\72 ed")).toEqual({
      ok: false,
      reason: "css_not_allowed",
    });
    expect(parseAgentDeclarations("background-image: url(x)")).toEqual({
      ok: false,
      reason: "style_not_allowed",
      detail: "backgroundImage",
    });
    expect(parseAgentDeclarations('font-family: "x;y"')).toMatchObject({
      ok: false,
    });
    expect(parseAgentDeclarations("--hero: url(x)")).toEqual({
      ok: false,
      reason: "style_not_allowed",
      detail: "--hero",
    });
    expect(parseAgentDeclarations("not css at all")).toEqual({
      ok: false,
      reason: "css_not_allowed",
    });
  });
});

test("the function list is exactly the table", () => {
  expect([...AGENT_CSS_FUNCTIONS].sort()).toEqual(
    [
      "calc",
      "min",
      "max",
      "clamp",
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
      "linear-gradient",
      "radial-gradient",
      "conic-gradient",
      "repeating-linear-gradient",
      "repeating-radial-gradient",
      "repeating-conic-gradient",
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
      "cubic-bezier",
      "steps",
      "repeat",
      "minmax",
      "fit-content",
      "var",
    ].sort()
  );
});

describe("the adversarial review", () => {
  test("4. a comment or an unclosed string never passes, in any value", () => {
    for (const text of [
      "red /*",
      "*/ red",
      "red */ blue",
      '"abc',
      "'abc",
      'rotate(")',
    ]) {
      expect(unparsedTextAllowed(text)).toBe(false);
      expect(styleValueAllowed(unparsed(text))).toBe(false);
      expect(styleDeclarationAllowed("color", unparsed(text))).toBe(false);
      expect(styleDeclarationAllowed("--y", unparsed(text))).toBe(false);
    }
    expect(
      styleValueAllowed({
        type: "fontFamily",
        value: ["a */ b"],
      })
    ).toBe(false);
    expect(unparsedTextAllowed('"a" "b"')).toBe(true);
  });
});

describe("attachability of a person's token (plan 2026-12-09, A1-2, R-A2, R-A3, P1)", () => {
  const assets = new Set(["img1"]);
  const asset = (id: string): ImageValue => ({
    type: "image",
    value: { type: "asset", value: id },
  });
  const url = (href: string): ImageValue => ({
    type: "image",
    value: { type: "url", url: href },
  });
  const attachable = (property: string, value: StyleValue) =>
    declarationAttachable(property, value, assets);
  const decl = (
    property: string,
    value: StyleValue,
    extra: Partial<StyleDecl> = {}
  ): StyleDecl => ({
    styleSourceId: "token",
    breakpointId: "base",
    property: property as StyleDecl["property"],
    value,
    ...extra,
  });

  test("a token of colour, spacing and font declarations is attachable", () => {
    expect(
      tokenAttachable(
        "token",
        [
          decl("color", { type: "keyword", value: "navy" }),
          decl("paddingTop", px(32)),
          decl("fontFamily", {
            type: "fontFamily",
            value: ["Inter", "sans-serif"],
          }),
          decl("fontWeight", { type: "unit", unit: "number", value: 600 }),
        ],
        assets
      )
    ).toBe(true);
  });

  test("a token with no declarations is attachable", () => {
    expect(tokenAttachable("token", [], assets)).toBe(true);
  });

  test("background-image of one of the site's images: attachable with assetImages true", () => {
    const value: StyleValue = { type: "layers", value: [asset("img1")] };
    expect(
      declarationAttachable("backgroundImage", value, assets, {
        assetImages: true,
      })
    ).toBe(true);
  });

  test("background-image of one of the site's images: not attachable with assetImages false", () => {
    const value: StyleValue = { type: "layers", value: [asset("img1")] };
    expect(
      declarationAttachable("backgroundImage", value, assets, {
        assetImages: false,
      })
    ).toBe(false);
  });

  test("AGENT_ATTACH_ASSET_IMAGES is true (owner decision R-A2, 2026-12-16)", () => {
    expect(AGENT_ATTACH_ASSET_IMAGES).toBe(true);
  });

  test("the default follows AGENT_ATTACH_ASSET_IMAGES", () => {
    expect(attachable("backgroundImage", asset("img1"))).toBe(
      AGENT_ATTACH_ASSET_IMAGES
    );
  });

  test("an asset id that is not one of the project's image assets is not attachable", () => {
    expect(attachable("backgroundImage", asset("img2"))).toBe(false);
    expect(
      attachable("backgroundImage", { type: "layers", value: [asset("font1")] })
    ).toBe(false);
  });

  test("an image of type url is not attachable", () => {
    expect(attachable("backgroundImage", url("https://x.example/a.png"))).toBe(
      false
    );
  });

  test("layers [asset image, url image] and [linear-gradient, url image] are not attachable", () => {
    expect(
      attachable("backgroundImage", {
        type: "layers",
        value: [asset("img1"), url("https://x.example/a.png")],
      })
    ).toBe(false);
    expect(
      attachable("backgroundImage", {
        type: "layers",
        value: [
          unparsed("linear-gradient(red, blue)"),
          url("https://x.example/a.png"),
        ],
      })
    ).toBe(false);
  });

  test("image-set in unparsed text, with a string or a url, and as a function, is not attachable", () => {
    expect(
      attachable("backgroundImage", unparsed('image-set("a.png" 1x)'))
    ).toBe(false);
    expect(
      attachable("backgroundImage", unparsed("image-set(url(a.png) 1x)"))
    ).toBe(false);
    expect(
      attachable("backgroundImage", {
        type: "function",
        name: "image-set",
        args: { type: "tuple", value: [unparsed('"a.png"')] },
      })
    ).toBe(false);
  });

  test("an unparsed url however it is written is not attachable", () => {
    for (const text of ["url(a.png)", "URL(a.png)", "u\\rl(a.png)"]) {
      expect(attachable("backgroundImage", unparsed(text)), text).toBe(false);
    }
  });

  test("a url in a var fallback is not attachable", () => {
    expect(
      attachable("backgroundImage", {
        type: "var",
        value: "x",
        fallback: unparsed("url(a.png)"),
      })
    ).toBe(false);
  });

  test("var(--bg) with no fallback is attachable (R-A3: a person's variable may hold a url)", () => {
    expect(attachable("backgroundImage", { type: "var", value: "bg" })).toBe(
      true
    );
  });

  test("a custom property holding a url is not attachable; one holding red is", () => {
    expect(attachable("--x", unparsed("url(a.png)"))).toBe(false);
    expect(attachable("--x", { type: "keyword", value: "red" })).toBe(true);
  });

  test("a vendor property stored as WebkitBackgroundClip is not attachable (the property grammar)", () => {
    expect(
      attachable("WebkitBackgroundClip", { type: "keyword", value: "text" })
    ).toBe(false);
  });

  test("a shadow and a font family within the grammar are attachable", () => {
    expect(
      attachable("boxShadow", {
        type: "layers",
        value: [
          {
            type: "shadow",
            position: "outset",
            offsetX: px(1),
            offsetY: px(2),
            blur: px(3),
            color: { type: "rgb", r: 0, g: 0, b: 0, alpha: 0.5 },
          },
        ],
      })
    ).toBe(true);
    expect(
      attachable("fontFamily", { type: "fontFamily", value: ["Inter"] })
    ).toBe(true);
  });

  test("tokenAttachable is false when one declaration at a non-base breakpoint or a :hover state fails", () => {
    const fine = decl("color", { type: "keyword", value: "red" });
    expect(
      tokenAttachable(
        "token",
        [
          fine,
          decl("backgroundImage", url("https://x.example/a.png"), {
            breakpointId: "bp767",
          }),
        ],
        assets
      )
    ).toBe(false);
    expect(
      tokenAttachable(
        "token",
        [
          fine,
          decl("backgroundImage", unparsed("url(a.png)"), { state: ":hover" }),
        ],
        assets
      )
    ).toBe(false);
  });

  test("tokenAttachable ignores another source's declarations", () => {
    expect(
      tokenAttachable(
        "token",
        [
          decl("backgroundImage", url("https://x.example/a.png"), {
            styleSourceId: "other",
          }),
        ],
        assets
      )
    ).toBe(true);
  });

  test("a token with a ::placeholder declaration is not attachable (P1: the state is checked)", () => {
    expect(
      tokenAttachable(
        "token",
        [
          decl(
            "color",
            { type: "keyword", value: "red" },
            { state: "::placeholder" }
          ),
        ],
        assets
      )
    ).toBe(false);
    expect(
      tokenAttachable(
        "token",
        [decl("color", { type: "keyword", value: "red" }, { state: ":hover" })],
        assets
      )
    ).toBe(true);
  });

  test("declaresImageWidth: width, inlineSize, objectFit or aspectRatio at any breakpoint or state, not minWidth or maxWidth", () => {
    const sources = new Set(["token"]);
    for (const property of [
      "width",
      "inlineSize",
      "objectFit",
      "aspectRatio",
    ]) {
      expect(
        declaresImageWidth(sources, [
          decl(property, px(10), { breakpointId: "bp767", state: ":hover" }),
        ]),
        property
      ).toBe(true);
    }
    for (const property of ["minWidth", "maxWidth", "height"]) {
      expect(
        declaresImageWidth(sources, [decl(property, px(10))]),
        property
      ).toBe(false);
    }
    expect(
      declaresImageWidth(new Set(["other"]), [decl("width", px(10))])
    ).toBe(false);
  });
});

describe("the image fix's triggers and its own width (code review items 1 and 3)", () => {
  const decl = (
    styleSourceId: string,
    property: string,
    value: StyleValue
  ): StyleDecl => ({
    styleSourceId,
    breakpointId: "bp767",
    property: property as StyleDecl["property"],
    value,
  });
  const fit: StyleValue = { type: "keyword", value: "fit-content" };

  test("a height or block size triggers, auto does not", () => {
    expect(triggersImageFix("height", px(46))).toBe(true);
    expect(triggersImageFix("blockSize", px(46))).toBe(true);
    expect(triggersImageFix("height", { type: "keyword", value: "auto" })).toBe(
      false
    );
    expect(triggersImageFix("height", { type: "keyword", value: "AUTO" })).toBe(
      false
    );
    expect(triggersImageFix("maxHeight", px(46))).toBe(false);
  });

  test("width: fit-content in the image's own local source blocks nothing; elsewhere it blocks", () => {
    const sources = new Set(["local", "token"]);
    expect(isFitContent(fit)).toBe(true);
    expect(
      declaresImageWidth(sources, [decl("local", "width", fit)], "local")
    ).toBe(false);
    expect(declaresImageWidth(sources, [decl("local", "width", fit)])).toBe(
      true
    );
    expect(
      declaresImageWidth(sources, [decl("token", "width", fit)], "local")
    ).toBe(true);
    expect(
      declaresImageWidth(sources, [decl("local", "width", px(20))], "local")
    ).toBe(true);
    expect(
      declaresImageWidth(sources, [decl("local", "inlineSize", fit)], "local")
    ).toBe(true);
  });
});
