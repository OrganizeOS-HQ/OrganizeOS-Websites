import { describe, expect, test } from "vitest";
import type { StyleValue } from "@webstudio-is/css-engine";
import {
  AGENT_CSS_FUNCTIONS,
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
