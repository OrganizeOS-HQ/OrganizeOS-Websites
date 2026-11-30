// These pin what upstream's HTML importer emits. The fragment filter
// (organizeos-agent-fragment.server.ts) is written against them; when one
// fails after an upstream merge, re-review the filter before changing the
// expectation.
import { describe, expect, test } from "vitest";
import { generateFragmentFromHtml } from "@webstudio-is/project-build/runtime";
import { ROOT_INSTANCE_ID } from "@webstudio-is/sdk";
import {
  attributeTypesHtml,
  recordedAttributeTypes,
} from "./__fixtures__/organizeos-agent-attribute-types";

const seen: string[] = [];
const importHtml = (html: string) => {
  seen.push(html);
  return generateFragmentFromHtml(html);
};

const propsOf = (
  fragment: ReturnType<typeof generateFragmentFromHtml>,
  instanceId: string
) => fragment.props.filter((prop) => prop.instanceId === instanceId);

describe("the importer's instances", () => {
  test("a section with a heading, a paragraph and text becomes ws:element instances with text children", () => {
    const fragment = importHtml(
      "<section><h2>T</h2><p>Hello <strong>world</strong></p></section>"
    );
    expect(fragment.children).toEqual([{ type: "id", value: "0" }]);
    expect(fragment.instances).toEqual([
      {
        type: "instance",
        id: "0",
        component: "ws:element",
        tag: "section",
        children: [
          { type: "id", value: "1" },
          { type: "id", value: "2" },
        ],
      },
      {
        type: "instance",
        id: "1",
        component: "ws:element",
        tag: "h2",
        children: [{ type: "text", value: "T" }],
      },
      {
        type: "instance",
        id: "2",
        component: "ws:element",
        tag: "p",
        children: [
          { type: "text", value: "Hello " },
          { type: "id", value: "3" },
        ],
      },
      {
        type: "instance",
        id: "3",
        component: "ws:element",
        tag: "strong",
        children: [{ type: "text", value: "world" }],
      },
    ]);
    expect(fragment.props).toEqual([]);
    expect(fragment.resources).toEqual([]);
    expect(fragment.dataSources).toEqual([]);
    expect(fragment.assets).toEqual([]);
  });

  test("text that looks like an expression stays text", () => {
    const fragment = importHtml(
      "<p>Hi <span>{x}</span> $ws$dataSource$abc</p>"
    );
    for (const instance of fragment.instances) {
      for (const child of instance.children) {
        expect(["id", "text"]).toContain(child.type);
      }
    }
  });

  test("text beside a block element is wrapped in a span", () => {
    const fragment = importHtml("<div>text<section>s</section></div>");
    expect(fragment.instances.map((instance) => instance.tag)).toEqual([
      "div",
      "span",
      "section",
    ]);
  });

  test("iframe, svg, form, input, video, picture, object, textarea and select become ws:element instances with their tags", () => {
    for (const tag of [
      "iframe",
      "svg",
      "form",
      "input",
      "video",
      "picture",
      "object",
      "textarea",
      "select",
    ]) {
      const fragment = importHtml(`<${tag}></${tag}>`);
      expect(fragment.instances[0]).toMatchObject({
        component: "ws:element",
        tag,
      });
    }
  });

  test("link, meta, base, template, noscript and a custom element are dropped with their subtree", () => {
    const fragment = importHtml(
      '<link rel="x"><meta name="y"><base href="/"><template><p>t</p></template><noscript><p>n</p></noscript><my-widget><p>gone</p></my-widget><p>kept</p>'
    );
    expect(fragment.instances).toEqual([
      {
        type: "instance",
        id: "0",
        component: "ws:element",
        tag: "p",
        children: [{ type: "text", value: "kept" }],
      },
    ]);
  });

  test("script becomes an HtmlEmbed labelled Script with clientOnly and code", () => {
    const fragment = importHtml("<script>alert(1)</script>");
    expect(fragment.instances).toEqual([
      {
        type: "instance",
        id: "0",
        component: "HtmlEmbed",
        label: "Script",
        children: [],
      },
    ]);
    expect(fragment.props.map((prop) => [prop.name, prop.type])).toEqual([
      ["clientOnly", "boolean"],
      ["code", "string"],
    ]);
  });

  test("a script inside svg is an HtmlEmbed too", () => {
    const fragment = importHtml("<svg><script>x</script></svg>");
    expect(fragment.instances[1]).toMatchObject({
      component: "HtmlEmbed",
      label: "Script",
    });
  });
});

describe("the importer's props", () => {
  test("a link keeps href, target and rel as string props named as written", () => {
    const fragment = importHtml(
      '<a href="https://example.org" target="_blank" rel="noopener">x</a>'
    );
    expect(fragment.instances[0]).toMatchObject({
      component: "ws:element",
      tag: "a",
    });
    expect(fragment.props).toEqual([
      {
        id: "0:href",
        instanceId: "0",
        name: "href",
        type: "string",
        value: "https://example.org",
      },
      {
        id: "0:target",
        instanceId: "0",
        name: "target",
        type: "string",
        value: "_blank",
      },
      {
        id: "0:rel",
        instanceId: "0",
        name: "rel",
        type: "string",
        value: "noopener",
      },
    ]);
  });

  test("an encoded tab in an href arrives decoded, as a control character", () => {
    const fragment = importHtml('<a href="java&#9;script:x">x</a>');
    expect(fragment.props[0]).toMatchObject({
      name: "href",
      type: "string",
      value: "java\tscript:x",
    });
  });

  test("img becomes the Image component with no tag, and its attributes are typed props", () => {
    const fragment = importHtml(
      '<img src="asset:abc" alt="d" width="10" height="20" loading="lazy">'
    );
    expect(fragment.instances).toEqual([
      { type: "instance", id: "0", component: "Image", children: [] },
    ]);
    expect(fragment.props).toEqual([
      {
        id: "0:src",
        instanceId: "0",
        name: "src",
        type: "string",
        value: "asset:abc",
      },
      { id: "0:alt", instanceId: "0", name: "alt", type: "string", value: "d" },
      {
        id: "0:width",
        instanceId: "0",
        name: "width",
        type: "number",
        value: 10,
      },
      {
        id: "0:height",
        instanceId: "0",
        name: "height",
        type: "number",
        value: 20,
      },
      {
        id: "0:loading",
        instanceId: "0",
        name: "loading",
        type: "string",
        value: "lazy",
      },
    ]);
  });

  test("every allowlisted attribute has the type AGENT_ATTRIBUTE_TYPES will record", () => {
    const fragment = importHtml(attributeTypesHtml);
    const emitted = new Map<string, string>();
    for (const prop of fragment.props) {
      const instance = fragment.instances.find(
        (instance) => instance.id === prop.instanceId
      );
      const holder =
        instance?.component === "Image" ? "Image" : (instance?.tag ?? "");
      const key = ["div"].includes(holder)
        ? `*:${prop.name}`
        : `${holder}:${prop.name}`;
      emitted.set(key, prop.type);
    }
    expect([...emitted].sort()).toEqual(
      recordedAttributeTypes.map(([key, type]) => [key, type]).sort()
    );
  });

  test("aria attributes are typed by their own spec entry", () => {
    const fragment = importHtml(
      '<div aria-label="x" aria-hidden="true" aria-level="2">x</div>'
    );
    expect(fragment.props.map((prop) => [prop.name, prop.type])).toEqual([
      ["aria-label", "string"],
      ["aria-hidden", "boolean"],
      ["aria-level", "number"],
    ]);
  });

  test("an unmatched class stays a class prop", () => {
    const fragment = importHtml('<div class="x y">x</div>');
    expect(fragment.props).toEqual([
      {
        id: "0:class",
        instanceId: "0",
        name: "class",
        type: "string",
        value: "x y",
      },
    ]);
  });

  test("data-ws-* attributes are skipped and onclick, srcdoc, srcset, ping, form and name arrive as string props", () => {
    const div = importHtml('<div data-ws-tag="iframe" onclick="x">a</div>');
    expect(div.props.map((prop) => [prop.name, prop.type])).toEqual([
      ["onclick", "string"],
    ]);
    expect(importHtml('<iframe srcdoc="x"></iframe>').props[0]).toMatchObject({
      name: "srcdoc",
      type: "string",
    });
    expect(importHtml('<img srcset="a 1x">').props[0]).toMatchObject({
      name: "srcset",
      type: "string",
    });
    expect(importHtml('<a ping="https://x">x</a>').props[0]).toMatchObject({
      name: "ping",
      type: "string",
    });
    expect(
      importHtml('<button form="f" type="button">x</button>').props.map(
        (prop) => [prop.name, prop.type]
      )
    ).toEqual([
      ["form", "string"],
      ["type", "string"],
    ]);
    expect(importHtml('<input name="a">').props[0]).toMatchObject({
      name: "name",
      type: "string",
    });
  });

  test("data-ws-text-content becomes the element's text", () => {
    const fragment = importHtml('<div data-ws-text-content="hello"></div>');
    expect(fragment.props).toEqual([]);
    expect(fragment.instances[0].children).toEqual([
      { type: "text", value: "hello" },
    ]);
  });
});

describe("the importer's styles", () => {
  test("an inline style becomes a local style source on the base breakpoint with typed values", () => {
    const fragment = importHtml(
      '<div style="padding: 8px; color: red">x</div>'
    );
    expect(fragment.styleSources).toEqual([
      { type: "local", id: "0:ws:style" },
    ]);
    expect(fragment.styleSourceSelections).toEqual([
      { instanceId: "0", values: ["0:ws:style"] },
    ]);
    expect(fragment.breakpoints).toEqual([{ id: "base", label: "" }]);
    expect(
      fragment.styles.map((decl) => [
        decl.breakpointId,
        decl.property,
        decl.value.type,
      ])
    ).toEqual([
      ["base", "paddingTop", "unit"],
      ["base", "paddingRight", "unit"],
      ["base", "paddingBottom", "unit"],
      ["base", "paddingLeft", "unit"],
      // a named colour is a keyword, not rgb or color
      ["base", "color", "keyword"],
    ]);
  });

  test("a class rule becomes a design token and its media query a fragment breakpoint", () => {
    const fragment = importHtml(
      '<style>.card{padding:8px}@media (max-width: 767px){.card{padding:4px}}</style><div class="card">x</div>'
    );
    expect(fragment.styleSources).toEqual([
      { type: "token", id: "1", name: "card" },
    ]);
    expect(fragment.breakpoints).toEqual([
      { id: "base", label: "" },
      { id: "0", label: "≤ 767px", maxWidth: 767 },
    ]);
    expect(fragment.styleSourceSelections).toEqual([
      { instanceId: "0", values: ["1"] },
    ]);
    expect(fragment.props).toEqual([]);
    expect(
      fragment.instances.some((instance) => instance.component === "HtmlEmbed")
    ).toBe(false);
    expect(new Set(fragment.styles.map((decl) => decl.breakpointId))).toEqual(
      new Set(["base", "0"])
    );
  });

  test("a range and a condition media query become fragment breakpoints", () => {
    const fragment = importHtml(
      '<style>@media (prefers-color-scheme: dark){.a{color:red}} @media (min-width: 768px) and (max-width: 991px){.a{color:blue}}</style><p class="a">x</p>'
    );
    expect(fragment.breakpoints).toEqual([
      {
        id: "0",
        label: "Prefers Color Scheme Dark",
        condition: "prefers-color-scheme:dark",
      },
      {
        id: "1",
        label: "≥ 768px and ≤ 991px",
        minWidth: 768,
        maxWidth: 991,
      },
    ]);
  });

  test("a class rule with a state carries it, and a functional pseudo-class loses its argument", () => {
    const hover = importHtml(
      '<style>.btn:hover{color:red}</style><a class="btn">x</a>'
    );
    expect(hover.styles).toEqual([
      {
        styleSourceId: "1",
        breakpointId: "base",
        property: "color",
        value: { type: "keyword", value: "red" },
        state: ":hover",
      },
    ]);
    const states = importHtml(
      '<style>.a::before{content:"x"}.a::selection{color:red}.a[data-x]{color:red}.a:nth-child(2){color:red}</style><p class="a">x</p>'
    );
    expect(states.styles.map((decl) => decl.state)).toEqual([
      "::before",
      "::selection",
      "[data-x]",
      ":nth-child",
    ]);
  });

  test("compound and nested class rules become tokens named with . and __, and the compound's classes stay a class prop", () => {
    const fragment = importHtml(
      '<style>.a.b{color:red} .a > .c{color:blue}</style><div class="a b"><p class="c">x</p></div>'
    );
    expect(fragment.styleSources).toEqual([
      { type: "token", id: "2", name: "a.b" },
      { type: "token", id: "3", name: "a__c" },
    ]);
    expect(fragment.props).toEqual([
      {
        id: "0:class",
        instanceId: "0",
        name: "class",
        type: "string",
        value: "a b",
      },
    ]);
  });

  test("a matched class leaves the unmatched ones as a class prop", () => {
    const fragment = importHtml(
      '<style>.a{color:red}</style><p class="a b">x</p>'
    );
    expect(fragment.props).toEqual([
      {
        id: "0:class",
        instanceId: "0",
        name: "class",
        type: "string",
        value: "b",
      },
    ]);
  });

  test("an escaped class name becomes a token with the unescaped name", () => {
    const fragment = importHtml(
      '<style>.\\7b x{color:red}</style><p class="{x">x</p>'
    );
    expect(fragment.styleSources).toEqual([
      { type: "token", id: "1", name: "{x" },
    ]);
  });

  test("a :root rule becomes a local style source selected by :root", () => {
    const fragment = importHtml("<style>:root{--brand:#123456}</style>");
    expect(fragment.instances).toEqual([]);
    expect(fragment.styleSourceSelections).toEqual([
      { instanceId: ROOT_INSTANCE_ID, values: ["0"] },
    ]);
    expect(ROOT_INSTANCE_ID).toBe(":root");
    expect(fragment.styleSources).toEqual([{ type: "local", id: "0" }]);
  });

  test("a style block with an element selector becomes an HtmlEmbed labelled Style", () => {
    const fragment = importHtml("<style>div{color:red}</style>");
    expect(fragment.instances).toEqual([
      {
        type: "instance",
        id: "0",
        component: "HtmlEmbed",
        label: "Style",
        children: [],
      },
    ]);
  });

  test("@keyframes, @font-face, @media print, @supports and @import are kept as an HtmlEmbed", () => {
    for (const css of [
      "@keyframes k{from{opacity:0}to{opacity:1}}",
      "@font-face{font-family:x;src:url(x.woff)}",
      "@media print{.a{color:red}}",
      "@supports (display:grid){.a{color:green}}",
      "@import url(x); .a{color:red}",
    ]) {
      const fragment = importHtml(`<style>${css}</style><p class="a">x</p>`);
      expect(fragment.instances[0]).toMatchObject({
        component: "HtmlEmbed",
        label: "Style",
      });
    }
  });

  test("an inline background-image url becomes an image style value", () => {
    const fragment = importHtml(
      '<div style="background-image: url(https://x/y.png)">x</div>'
    );
    expect(fragment.styles[0]).toMatchObject({
      property: "backgroundImage",
      value: {
        type: "layers",
        value: [
          { type: "image", value: { type: "url", url: "https://x/y.png" } },
        ],
      },
    });
  });

  test("mask, list-style-image and border-image urls are image values, and a cursor url is unparsed", () => {
    const fragment = importHtml(
      '<div style="mask: url(x); list-style-image: url(x); cursor: url(x), auto; border-image: url(x) 30">x</div>'
    );
    const byProperty = new Map(
      fragment.styles.map((decl) => [decl.property, decl.value])
    );
    expect(byProperty.get("maskImage")?.type).toBe("image");
    expect(byProperty.get("listStyleImage")?.type).toBe("image");
    expect(byProperty.get("borderImageSource")?.type).toBe("image");
    expect(byProperty.get("cursor")).toEqual({
      type: "unparsed",
      value: "url(x),auto",
    });
  });

  test("an escaped url is dropped from an inline style and is an invalid value in a class rule", () => {
    // Inline (shorthand, longhand and custom property): the declaration is
    // dropped, and only the empty local style source is left.
    for (const declaration of [
      "background: \\75rl(https://x)",
      "background-image: \\75rl(https://x)",
      "--x: \\75rl(https://x)",
    ]) {
      const fragment = importHtml(`<div style="${declaration}">x</div>`);
      expect(fragment.styles).toEqual([]);
      expect(fragment.styleSources).toEqual([
        { type: "local", id: "0:ws:style" },
      ]);
    }
    const rule = importHtml(
      '<style>.a{background-image: \\75rl(x)}</style><p class="a">x</p>'
    );
    expect(rule.styles[0].value).toEqual({
      type: "invalid",
      value: "\\75rl(x)",
    });
  });

  test("expression() is an invalid value, image-set() and a var fallback url are unparsed text", () => {
    expect(
      importHtml('<div style="color: expression(alert(1))">x</div>').styles[0]
        .value
    ).toEqual({ type: "invalid", value: "expression(alert(1))" });
    expect(
      importHtml(
        "<div style=\"background-image: image-set('a.png' 1x)\">x</div>"
      ).styles[0].value
    ).toEqual({
      type: "layers",
      value: [{ type: "unparsed", value: 'image-set("a.png"1x)' }],
    });
    const custom = importHtml(
      '<div style="--a: var(--b, url(x)); --c: attr(data-x)">x</div>'
    );
    expect(custom.styles.map((decl) => decl.value)).toEqual([
      {
        type: "var",
        value: "b",
        fallback: { type: "unparsed", value: "url(x)" },
      },
      { type: "unparsed", value: "attr(data-x)" },
    ]);
  });

  test("a font family is stored decoded, so a quoted name can hold braces and an escape", () => {
    expect(
      importHtml(
        "<div style='font-family: \"x}a[href*=donate]{display:none}\"'>x</div>"
      ).styles[0].value
    ).toEqual({
      type: "fontFamily",
      value: ["x}a[href*=donate]{display:none}"],
    });
    expect(
      importHtml('<div style="font-family: a\\7d b">x</div>').styles[0].value
    ).toEqual({ type: "fontFamily", value: ["a\\7d b"] });
  });

  test("the typed values a landing section uses", () => {
    const fragment = importHtml(
      "<div style=\"width: calc(100% - 2rem); transform: translateX(1px); box-shadow: 0 1px 2px rgba(0,0,0,.5); font-family: Inter, 'Open Sans', sans-serif; color: var(--a, red); filter: blur(2px); grid-template-columns: repeat(3, minmax(0, 1fr))\">x</div>"
    );
    const byProperty = new Map(
      fragment.styles.map((decl) => [decl.property, decl.value])
    );
    expect(byProperty.get("width")).toEqual({
      type: "unparsed",
      value: "calc(100% - 2rem)",
    });
    expect(byProperty.get("transform")).toEqual({
      type: "tuple",
      value: [
        {
          type: "function",
          name: "translateX",
          args: {
            type: "layers",
            value: [{ type: "unit", unit: "px", value: 1 }],
          },
        },
      ],
    });
    expect(byProperty.get("boxShadow")?.type).toBe("layers");
    expect(byProperty.get("fontFamily")).toEqual({
      type: "fontFamily",
      value: ["Inter", "Open Sans", "sans-serif"],
    });
    expect(byProperty.get("color")).toEqual({
      type: "var",
      value: "a",
      fallback: { type: "unparsed", value: "red" },
    });
    expect(byProperty.get("filter")?.type).toBe("tuple");
    expect(byProperty.get("gridTemplateColumns")).toEqual({
      type: "unparsed",
      value: "repeat(3,minmax(0,1fr))",
    });
  });

  test("a nested class selector that matches nothing is listed in skippedSelectors", () => {
    const fragment = importHtml(
      '<style>.a .b{color:red}</style><div class="c">x</div>'
    );
    expect(fragment.skippedSelectors).toEqual([".a .b"]);
    expect(fragment.styleSources).toEqual([]);
  });
});

test("the fragment's resources, dataSources and assets are always empty", () => {
  expect(seen.length).toBeGreaterThan(20);
  for (const html of seen) {
    const fragment = generateFragmentFromHtml(html);
    expect(fragment.resources).toEqual([]);
    expect(fragment.dataSources).toEqual([]);
    expect(fragment.assets).toEqual([]);
  }
});
