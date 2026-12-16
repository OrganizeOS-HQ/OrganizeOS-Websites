import { describe, expect, test, vi } from "vitest";
import { toValue } from "@webstudio-is/css-engine";

// One test hands prepareAgentFragment its own importer output; every other
// test runs the real importer.
const importer = vi.hoisted(() => ({
  override: undefined as undefined | (() => unknown),
}));
vi.mock("@webstudio-is/project-build/runtime", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@webstudio-is/project-build/runtime")
    >();
  return {
    ...actual,
    generateFragmentFromHtml: (html: string) =>
      importer.override === undefined
        ? actual.generateFragmentFromHtml(html)
        : importer.override(),
  };
});
import type { Breakpoint, WebstudioFragment } from "@webstudio-is/sdk";
import {
  checkAgentFragment,
  prepareAgentFragment,
  type AgentExistingToken,
  type AgentFragmentContext,
} from "./organizeos-agent-fragment.server";
import { styleDeclarationAllowed } from "./organizeos-agent-styles.server";

const breakpoints = new Map<string, Breakpoint>([
  ["base", { id: "base", label: "" }],
  ["bp991", { id: "bp991", label: "Tablet", maxWidth: 991 }],
  ["bp767", { id: "bp767", label: "Mobile landscape", maxWidth: 767 }],
  ["bp479", { id: "bp479", label: "Mobile portrait", maxWidth: 479 }],
]);

/** The site's tokens by name: an attachable token with its name as id, unless given. */
const tokens = (
  entries: Record<string, Partial<AgentExistingToken>>
): ReadonlyMap<string, AgentExistingToken> =>
  new Map(
    Object.entries(entries).map(([name, token]) => [
      name,
      { id: name, attachable: true, setsImageWidth: false, ...token },
    ])
  );

const context: AgentFragmentContext = {
  existingTokens: tokens({ brand: { id: "brandToken" } }),
  breakpoints,
  imageAssetIds: new Set(["img1"]),
  existingIdValues: new Set(["taken"]),
};

const refusal = (html: string, ctx: AgentFragmentContext = context) => {
  const result = prepareAgentFragment(html, ctx);
  return result.ok ? undefined : result.refusal;
};

const accept = (html: string, ctx: AgentFragmentContext = context) => {
  const result = prepareAgentFragment(html, ctx);
  if (result.ok === false) {
    throw new Error(`refused: ${JSON.stringify(result.refusal)}`);
  }
  return result.value;
};

describe("elements", () => {
  test("refuses a script, naming it", () => {
    expect(refusal("<p>x</p><script>alert(1)</script>")).toEqual({
      reason: "tag_not_allowed",
      detail: "script",
    });
  });

  test("refuses an iframe, an svg, a form, an input, a video and a picture, naming each", () => {
    for (const tag of ["iframe", "svg", "form", "input", "video", "picture"]) {
      expect(refusal(`<div><${tag}></${tag}></div>`)).toEqual({
        reason: "tag_not_allowed",
        detail: tag,
      });
    }
  });

  test("refuses an svg holding a script, naming the first in document order", () => {
    expect(refusal("<svg><script>x</script></svg>")).toEqual({
      reason: "tag_not_allowed",
      detail: "svg",
    });
  });

  test("refuses a style block the importer keeps as an embed: an element selector, @keyframes, @font-face, @media print, @supports and @import", () => {
    for (const css of [
      "div{color:red}",
      "@keyframes k{from{opacity:0}to{opacity:1}}",
      "@font-face{font-family:x;src:url(x.woff)}",
      "@media print{.a{color:red}}",
      "@supports (display:grid){.a{color:green}}",
      "@import url(x); .a{color:red}",
    ]) {
      expect(refusal(`<style>${css}</style><p class="a">x</p>`)).toEqual({
        reason: "style_block_not_allowed",
      });
    }
  });
});

describe("attributes", () => {
  test("refuses button form=", () => {
    expect(refusal('<button form="f">x</button>')).toEqual({
      reason: "attribute_not_allowed",
      detail: "form",
    });
  });

  test("refuses a button type, which the spec leaves out", () => {
    expect(refusal('<button type="button">x</button>')).toEqual({
      reason: "attribute_not_allowed",
      detail: "type",
    });
  });

  test("refuses onclick", () => {
    expect(refusal('<div onclick="alert(1)">x</div>')).toEqual({
      reason: "attribute_not_allowed",
      detail: "onclick",
    });
  });

  test("refuses href javascript: plain, with a tab or newline in the scheme, and in mixed case", () => {
    for (const href of [
      "javascript:alert(1)",
      "java&#9;script:alert(1)",
      "java&#10;script:alert(1)",
      "JaVaScRiPt:alert(1)",
      "data:text/html,x",
      "//evil.example",
    ]) {
      expect(refusal(`<a href="${href}">x</a>`)).toEqual({
        reason: "link_not_allowed",
      });
    }
  });

  test("refuses an href off an a", () => {
    expect(refusal('<div href="https://x">x</div>')).toEqual({
      reason: "attribute_not_allowed",
      detail: "href",
    });
  });

  test("refuses a target outside its list", () => {
    expect(refusal('<a href="/x" target="evil">x</a>')).toEqual({
      reason: "attribute_value_not_allowed",
      detail: "target",
    });
  });

  test("refuses an id outside its grammar", () => {
    expect(refusal('<div id="1 a">x</div>')).toEqual({
      reason: "attribute_value_not_allowed",
      detail: "id",
    });
  });

  test("refuses an external image source and a data: source", () => {
    for (const src of [
      "https://x/y.png",
      "data:image/png;base64,AA",
      "/assets/x.png",
      "ASSET:img1",
    ]) {
      expect(refusal(`<img src="${src}">`)).toEqual({
        reason: "image_source_not_allowed",
      });
    }
  });

  test("refuses srcset and ping", () => {
    expect(refusal('<img src="asset:img1" srcset="a 1x">')).toEqual({
      reason: "image_source_not_allowed",
    });
    expect(refusal('<a href="/x" ping="https://x">x</a>')).toEqual({
      reason: "attribute_not_allowed",
      detail: "ping",
    });
  });

  test("refuses srcdoc", () => {
    // an iframe is refused as a tag before its attribute is read
    expect(refusal('<iframe srcdoc="x"></iframe>')).toEqual({
      reason: "tag_not_allowed",
      detail: "iframe",
    });
    expect(refusal('<div srcdoc="x">x</div>')).toEqual({
      reason: "attribute_not_allowed",
      detail: "srcdoc",
    });
  });

  test("refuses an asset of another project", () => {
    expect(refusal('<img src="asset:other">')).toEqual({
      reason: "image_not_found",
    });
  });

  test("refuses src on anything but an image", () => {
    expect(refusal('<div src="asset:img1">x</div>')).toEqual({
      reason: "attribute_not_allowed",
      detail: "src",
    });
  });

  test("rewrites asset:<id> to an asset prop, adds the asset's width, height and alt, and keeps the rest", () => {
    const prepared = accept('<img src="asset:img1" alt="x" loading="lazy">');
    const props = prepared.fragment.props;
    expect(props).toEqual([
      {
        id: "0:src",
        instanceId: "0",
        name: "src",
        type: "asset",
        value: "img1",
      },
      { id: "0:alt", instanceId: "0", name: "alt", type: "string", value: "x" },
      {
        id: "0:loading",
        instanceId: "0",
        name: "loading",
        type: "string",
        value: "lazy",
      },
      {
        id: "0:width",
        instanceId: "0",
        name: "width",
        type: "asset",
        value: "img1",
      },
      {
        id: "0:height",
        instanceId: "0",
        name: "height",
        type: "asset",
        value: "img1",
      },
    ]);
  });

  test("never writes a class, and counts every name dropped", () => {
    const prepared = accept(
      '<style>.card{padding:8px}</style><div class="card hook other">x</div><p class="lonely">y</p>'
    );
    expect(prepared.fragment.props).toEqual([]);
    expect(prepared.droppedClassCount).toBe(3);
    for (const html of [
      '<style>.a.b{color:red}</style><div class="a b c">x</div>',
      '<style>.donate-button.zz{color:red}</style><div class="donate-button zz">a</div>',
      '<style>.sr-only .q{color:red}</style><div class="sr-only"><p class="q">t</p></div>',
    ]) {
      const result = accept(html);
      expect(result.fragment.props.some((prop) => prop.name === "class")).toBe(
        false
      );
      expect(result.tokenCount).toBe(1);
    }
  });
});

describe("styles", () => {
  test("refuses a style value with url(, inline and in a class rule", () => {
    expect(
      refusal('<div style="background-image: url(https://x/y.png)">x</div>')
    ).toEqual({ reason: "style_not_allowed", detail: "backgroundImage" });
    expect(
      refusal(
        '<style>.a{background-image:url(x)}</style><div class="a">x</div>'
      )
    ).toEqual({ reason: "style_not_allowed", detail: "backgroundImage" });
    expect(refusal('<div style="mask: url(x)">x</div>')).toEqual({
      reason: "style_not_allowed",
      detail: "maskImage",
    });
    expect(refusal('<div style="cursor: url(x), auto">x</div>')).toEqual({
      reason: "style_not_allowed",
      detail: "cursor",
    });
  });

  test("refuses an escaped url", () => {
    // In a class rule the importer keeps it as an invalid value: refused.
    expect(
      refusal('<style>.a{background-image:\\75rl(x)}</style><p class="a">x</p>')
    ).toEqual({ reason: "style_not_allowed", detail: "backgroundImage" });
    // Inline, the importer drops the declaration (task 1's parity test), so
    // nothing of it reaches the fragment.
    const prepared = accept(
      '<div style="background: \\75rl(https://x)">x</div>'
    );
    expect(JSON.stringify(prepared.fragment)).not.toMatch(/75rl|https:\/\/x/);
    expect(prepared.fragment.styles).toEqual([]);
  });

  test("refuses a font family that would close its rule, inline and in a class rule", () => {
    expect(
      refusal(
        "<div style='font-family: \"x}a[href*=donate]{display:none}\"'>x</div>"
      )
    ).toEqual({ reason: "style_not_allowed", detail: "fontFamily" });
    expect(
      refusal(
        '<style>.a{font-family:"x}a[href*=donate]{display:none}"}</style><p class="a">x</p>'
      )
    ).toEqual({ reason: "style_not_allowed", detail: "fontFamily" });
  });

  test("refuses a custom property carrying a url or an unlisted function", () => {
    expect(refusal('<div style="--a: var(--b, url(x))">x</div>')).toEqual({
      reason: "style_not_allowed",
      detail: "--a",
    });
    expect(refusal('<div style="--c: attr(data-x)">x</div>')).toEqual({
      reason: "style_not_allowed",
      detail: "--c",
    });
  });

  test("refuses expression() and image-set()", () => {
    expect(refusal('<div style="color: expression(alert(1))">x</div>')).toEqual(
      { reason: "style_not_allowed", detail: "color" }
    );
    expect(
      refusal("<div style=\"background-image: image-set('a.png' 1x)\">x</div>")
    ).toEqual({ reason: "style_not_allowed", detail: "backgroundImage" });
  });

  test("refuses a :root rule", () => {
    expect(refusal("<style>:root{--brand:#123456}</style><p>x</p>")).toEqual({
      reason: "root_style_not_allowed",
    });
  });

  test("refuses a class that is already a token", () => {
    expect(
      refusal('<style>.brand{color:red}</style><p class="brand">x</p>')
    ).toEqual({ reason: "token_exists", detail: "brand" });
  });

  test("refuses a 31st new class", () => {
    const rules = Array.from(
      { length: 31 },
      (_, index) => `.c${index}{color:red}`
    ).join("");
    expect(refusal(`<style>${rules}</style><p>x</p>`)).toEqual({
      reason: "too_many_tokens",
    });
    const thirty = Array.from(
      { length: 30 },
      (_, index) => `.c${index}{color:red}`
    ).join("");
    expect(accept(`<style>${thirty}</style><p>x</p>`).tokenCount).toBe(30);
  });

  test("refuses a media query that is not a breakpoint of the site", () => {
    expect(
      refusal(
        '<style>@media (min-width: 1234px){.a{color:red}}</style><p class="a">x</p>'
      )
    ).toEqual({ reason: "breakpoint_not_found" });
    expect(
      refusal(
        '<style>@media (prefers-color-scheme: dark){.a{color:red}}</style><p class="a">x</p>'
      )
    ).toEqual({ reason: "breakpoint_not_found" });
  });

  test("refuses a state outside the list", () => {
    for (const selector of [
      ".a:nth-child(2)",
      ".a::selection",
      ".a[data-x]",
      ".a:has(.b)",
    ]) {
      expect(
        refusal(`<style>${selector}{color:red}</style><p class="a">x</p>`)
      ).toEqual({ reason: "state_not_allowed" });
    }
  });

  test("accepts the listed states", () => {
    accept(
      '<style>.a:hover{color:red}.a:focus-visible{color:blue}.a::before{content:"x"}</style><a class="a" href="/x">x</a>'
    );
  });
});

describe("token names", () => {
  test("refuses a class rule whose token name is outside the grammar", () => {
    for (const rule of [
      ".\\7b x{color:red}",
      ".a\\20 b{color:red}",
      `.a${"b".repeat(64)}{color:red}`,
    ]) {
      expect(refusal(`<style>${rule}</style><p>x</p>`)).toMatchObject({
        reason: "style_not_allowed",
      });
    }
  });

  test("accepts card, card.title and card__body", () => {
    const prepared = accept(
      '<style>.card{color:red}.card.title{color:blue}.card .body{color:green}</style><div class="card title"><p class="body">x</p></div>'
    );
    expect(
      prepared.fragment.styleSources.map((source) =>
        source.type === "token" ? source.name : ""
      )
    ).toEqual(["card", "card.title", "card__body"]);
  });
});

describe("limits", () => {
  test("refuses 24,001 bytes", () => {
    // 8,001 three-byte characters: 24,003 bytes in 8,008 characters
    const html = `<p>${"€".repeat(8001)}</p>`;
    expect(html.length).toBeLessThan(24_000);
    expect(refusal(html)).toEqual({ reason: "html_too_large" });
    const fits = `<p>${"a".repeat(23_993)}</p>`;
    expect(new TextEncoder().encode(fits).length).toBe(24_000);
    expect(prepareAgentFragment(fits, context).ok).toBe(true);
  });

  test("refuses 401 instances", () => {
    expect(refusal("<p>x</p>".repeat(401))).toEqual({
      reason: "too_many_elements",
    });
    expect(prepareAgentFragment("<p>x</p>".repeat(400), context).ok).toBe(true);
  });

  test("refuses depth 31", () => {
    const nest = (depth: number) =>
      `${"<div>".repeat(depth)}x${"</div>".repeat(depth)}`;
    expect(refusal(nest(31))).toEqual({ reason: "too_deep" });
    expect(prepareAgentFragment(nest(30), context).ok).toBe(true);
  });
});

describe("hand-built fragments", () => {
  const base = (): WebstudioFragment => ({
    children: [{ type: "id", value: "a" }],
    instances: [
      {
        type: "instance",
        id: "a",
        component: "ws:element",
        tag: "div",
        children: [{ type: "text", value: "x" }],
      },
    ],
    props: [],
    dataSources: [],
    resources: [],
    assets: [],
    breakpoints: [],
    styleSources: [],
    styleSourceSelections: [],
    styles: [],
  });

  test("the base fragment passes", () => {
    expect(checkAgentFragment(base(), context).ok).toBe(true);
  });

  test("refuses a fragment carrying a Resource, a data source or an asset", () => {
    const withResource = base();
    withResource.resources.push({
      id: "r",
      name: "r",
      method: "get",
      url: '"https://x"',
      headers: [],
    });
    const withDataSource = base();
    withDataSource.dataSources.push({
      id: "v",
      type: "variable",
      name: "v",
      value: { type: "string", value: "x" },
    });
    const withAsset = base();
    withAsset.assets.push({
      id: "img1",
      projectId: "p",
      size: 1,
      name: "x.png",
      format: "png",
      meta: { width: 1, height: 1 },
      type: "image",
      createdAt: "",
    });
    for (const fragment of [withResource, withDataSource, withAsset]) {
      expect(checkAgentFragment(fragment, context)).toEqual({
        ok: false,
        refusal: { reason: "data_not_allowed" },
      });
    }
  });

  test("refuses an expression child and a bound prop", () => {
    const expression = base();
    expression.instances[0].children = [
      { type: "expression", value: "$ws$dataSource$x" },
    ];
    expect(checkAgentFragment(expression, context)).toMatchObject({
      ok: false,
      refusal: { reason: "data_not_allowed" },
    });
    for (const type of [
      "expression",
      "action",
      "resource",
      "parameter",
      "json",
      "page",
    ]) {
      const bound = base();
      bound.props.push({
        id: "p",
        instanceId: "a",
        name: "title",
        type,
        value: "x",
      } as never);
      expect(checkAgentFragment(bound, context)).toMatchObject({
        ok: false,
        refusal: { reason: "data_not_allowed" },
      });
    }
  });

  test("refuses a component other than an element or an Image, a label and a name", () => {
    for (const component of [
      "Box",
      "HtmlEmbed",
      "ws:collection",
      "Slot",
      "ResourceForm",
    ]) {
      const fragment = base();
      fragment.instances[0] = {
        ...fragment.instances[0],
        component,
        tag: undefined,
      };
      expect(checkAgentFragment(fragment, context)).toEqual({
        ok: false,
        refusal: { reason: "tag_not_allowed", detail: component },
      });
    }
    const labelled = base();
    labelled.instances[0].label = "Script";
    expect(checkAgentFragment(labelled, context)).toMatchObject({
      ok: false,
      refusal: { reason: "tag_not_allowed" },
    });
    const named = base();
    named.instances[0].name = "x";
    expect(checkAgentFragment(named, context)).toMatchObject({
      ok: false,
      refusal: { reason: "tag_not_allowed" },
    });
  });

  test("refuses a reference to an existing token", () => {
    const fragment = { ...base(), referenceTokenIds: ["brandToken"] };
    expect(checkAgentFragment(fragment, context)).toMatchObject({
      ok: false,
      refusal: { reason: "data_not_allowed" },
    });
  });

  test("refuses a prop of an instance the fragment does not hold", () => {
    const fragment = base();
    fragment.props.push({
      id: "p",
      instanceId: "section",
      name: "title",
      type: "string",
      value: "x",
    });
    expect(checkAgentFragment(fragment, context)).toMatchObject({
      ok: false,
      refusal: { reason: "operation_refused" },
    });
  });

  test("refuses a selection or a style that points outside the fragment", () => {
    const selection = base();
    selection.styleSourceSelections.push({
      instanceId: "a",
      values: ["brandToken"],
    });
    expect(checkAgentFragment(selection, context)).toMatchObject({
      ok: false,
      refusal: { reason: "operation_refused" },
    });
    const style = base();
    style.styleSources.push({ type: "local", id: "l" });
    style.breakpoints.push({ id: "base", label: "" });
    style.styles.push({
      styleSourceId: "brandToken",
      breakpointId: "base",
      property: "color",
      value: { type: "keyword", value: "red" },
    });
    expect(checkAgentFragment(style, context)).toMatchObject({
      ok: false,
      refusal: { reason: "operation_refused" },
    });
  });

  test("refuses a typed image style value", () => {
    const fragment = base();
    fragment.styleSources.push({ type: "local", id: "l" });
    fragment.styleSourceSelections.push({ instanceId: "a", values: ["l"] });
    fragment.breakpoints.push({ id: "base", label: "" });
    fragment.styles.push({
      styleSourceId: "l",
      breakpointId: "base",
      property: "backgroundImage",
      value: { type: "image", value: { type: "asset", value: "img1" } },
    });
    expect(checkAgentFragment(fragment, context)).toEqual({
      ok: false,
      refusal: { reason: "style_not_allowed", detail: "backgroundImage" },
    });
  });
});

describe("counts", () => {
  test("counts link, meta, base and custom elements as dropped (an approximate, informational count)", () => {
    const prepared = accept(
      '<link rel="x"><meta name="y"><base href="/"><my-widget><p>gone</p></my-widget><!-- <iframe> --><p>kept</p>'
    );
    expect(prepared.droppedCount).toBe(4);
    expect(prepared.elementCount).toBe(1);
  });

  test("counts skipped selectors and removes them from the fragment", () => {
    const prepared = accept("<style>.a .b{color:red}</style><div>x</div>");
    expect(prepared.skippedSelectorCount).toBe(1);
    expect("skippedSelectors" in prepared.fragment).toBe(false);
  });
});

test("accepts a realistic landing section with class rules and a media query that matches a breakpoint", () => {
  const html = `
<style>
.hero { padding: 64px 24px; background: linear-gradient(180deg, #0b1f3a, #12355b); color: #fff; }
.hero-title { font-size: clamp(2rem, 5vw, 3.5rem); font-family: Inter, "Open Sans", sans-serif; margin: 0 0 16px; }
.btn { display: inline-block; padding: 12px 20px; border-radius: 8px; background-color: #f5a623; color: #0b1f3a; text-decoration: none; transition: background-color 0.2s ease; }
.btn:hover { background-color: #ffc04d; }
.features { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; list-style: none; padding: 0; }
@media (max-width: 767px) {
  .hero { padding: 32px 16px; }
  .features { grid-template-columns: 1fr; }
}
</style>
<section class="hero" id="hero">
  <h1 class="hero-title">Organize your neighbours</h1>
  <p>Join thousands of volunteers building power where they live.</p>
  <a class="btn" href="/get-involved">Get involved</a>
  <a class="btn" href="https://example.org/donate" target="_blank" rel="noopener">Donate</a>
  <img src="asset:img1" alt="Volunteers at a rally" loading="lazy">
  <ul class="features">
    <li>Door knocking</li>
    <li>Phone banks</li>
    <li>Community meetings</li>
  </ul>
</section>`;
  const prepared = accept(html);
  expect(prepared.rootCount).toBe(1);
  expect(prepared.tokenCount).toBe(4);
  expect(prepared.elementCount).toBe(10);
  expect(prepared.droppedCount).toBe(0);
  expect(prepared.droppedClassCount).toBe(0);
  for (const instance of prepared.fragment.instances) {
    expect(["ws:element", "Image"]).toContain(instance.component);
  }
  expect(prepared.fragment.breakpoints.map((bp) => bp.maxWidth)).toEqual([
    undefined,
    767,
  ]);
  expect(
    prepared.fragment.props.find((prop) => prop.name === "src")
  ).toMatchObject({ type: "asset", value: "img1" });
});

describe("the adversarial review", () => {
  const handBuilt = (
    instances: WebstudioFragment["instances"],
    props: WebstudioFragment["props"] = []
  ): WebstudioFragment => ({
    children: [{ type: "id", value: instances[0].id }],
    instances,
    props,
    dataSources: [],
    resources: [],
    assets: [],
    breakpoints: [],
    styleSources: [],
    styleSourceSelections: [],
    styles: [],
  });

  test("2. an hr or an Image holding children is refused", () => {
    const hr = handBuilt([
      {
        type: "instance",
        id: "a",
        component: "ws:element",
        tag: "hr",
        children: [{ type: "id", value: "b" }],
      },
      {
        type: "instance",
        id: "b",
        component: "ws:element",
        tag: "p",
        children: [{ type: "text", value: "x" }],
      },
    ]);
    expect(checkAgentFragment(hr, context)).toEqual({
      ok: false,
      refusal: { reason: "tag_not_allowed", detail: "hr" },
    });
    const image = handBuilt([
      {
        type: "instance",
        id: "a",
        component: "Image",
        children: [{ type: "text", value: "x" }],
      },
    ]);
    expect(checkAgentFragment(image, context)).toEqual({
      ok: false,
      refusal: { reason: "tag_not_allowed", detail: "Image" },
    });
  });

  test("4. nothing that serializes to a comment survives an inline style", () => {
    for (const html of [
      '<div style="--y: * / z">x</div>',
      '<div style="--y: */ z">x</div>',
      '<div style="color: red /*">x</div>',
    ]) {
      const result = prepareAgentFragment(html, context);
      if (result.ok) {
        for (const style of result.value.fragment.styles) {
          expect(toValue(style.value)).not.toMatch(/\/\*|\*\//);
        }
      }
    }
  });

  test("5. two props of one name on an element are refused", () => {
    const fragment = handBuilt(
      [
        {
          type: "instance",
          id: "a",
          component: "ws:element",
          tag: "div",
          children: [],
        },
      ],
      [
        {
          id: "p1",
          instanceId: "a",
          name: "title",
          type: "string",
          value: "x",
        },
        {
          id: "p2",
          instanceId: "a",
          name: "title",
          type: "string",
          value: "y",
        },
      ]
    );
    expect(checkAgentFragment(fragment, context)).toEqual({
      ok: false,
      refusal: { reason: "attribute_not_allowed", detail: "title" },
    });
  });

  test("9. an id the site has, or one used twice, is refused", () => {
    expect(refusal('<div id="taken">x</div>')).toEqual({
      reason: "attribute_value_not_allowed",
      detail: "id",
    });
    expect(refusal('<div id="a">x</div><p id="a">y</p>')).toEqual({
      reason: "attribute_value_not_allowed",
      detail: "id",
    });
  });

  test("10. rel holds known tokens, and a new tab gets noopener", () => {
    expect(refusal('<a href="/x" rel="evil">x</a>')).toEqual({
      reason: "attribute_value_not_allowed",
      detail: "rel",
    });
    const relOf = (html: string) =>
      accept(html).fragment.props.find((prop) => prop.name === "rel")?.value;
    expect(relOf('<a href="/x" target="_blank">x</a>')).toBe("noopener");
    expect(relOf('<a href="/x" target="_blank" rel="noreferrer">x</a>')).toBe(
      "noreferrer noopener"
    );
    expect(relOf('<a href="/x" target="_self">x</a>')).toBe(undefined);
  });
});

describe("token reuse on insert (plan 2026-12-09, A1-3, R-A1, R-A7)", () => {
  const withTokens = (
    entries: Record<string, Partial<AgentExistingToken>>
  ): AgentFragmentContext => ({ ...context, existingTokens: tokens(entries) });
  const tokenNames = (
    fragment: WebstudioFragment,
    instanceId: string
  ): string[] => {
    const selection = fragment.styleSourceSelections.find(
      (item) => item.instanceId === instanceId
    );
    return (selection?.values ?? []).map((value) => {
      const source = fragment.styleSources.find((item) => item.id === value);
      return source?.type === "token"
        ? `${fragment.referenceTokenIds?.includes(value) ? "ref " : ""}${source.name}`
        : "local";
    });
  };
  const only = (fragment: WebstudioFragment) => {
    const [instance] = fragment.instances;
    return instance.id;
  };

  test("a class naming one attachable token attaches it as a reference, and writes no prop", () => {
    const prepared = accept('<p class="brand">x</p>');
    const { fragment } = prepared;
    expect(fragment.props).toEqual([]);
    const references = fragment.styleSources.filter(
      (source) => source.type === "token"
    );
    expect(references).toHaveLength(1);
    expect(references[0]).toMatchObject({ type: "token", name: "brand" });
    expect(fragment.referenceTokenIds).toEqual([references[0].id]);
    expect(fragment.styleSourceSelections).toEqual([
      { instanceId: only(fragment), values: [references[0].id] },
    ]);
    expect(fragment.styles).toEqual([]);
    expect(prepared.attachedTokenCount).toBe(1);
    expect(prepared.droppedClassCount).toBe(0);
    expect(prepared.droppedClassNames).toEqual([]);
    expect(prepared.tokenCount).toBe(0);
  });

  test("the same with a style block (the resolved path) and without one (the plain-prop path)", () => {
    for (const html of [
      '<p class="brand">x</p>',
      '<style>.other{color:red}</style><p class="brand">x</p>',
    ]) {
      const prepared = accept(html);
      expect(prepared.attachedTokenCount, html).toBe(1);
      expect(prepared.fragment.props, html).toEqual([]);
      expect(prepared.fragment.referenceTokenIds, html).toHaveLength(1);
    }
  });

  test("two elements naming one token share one reference and count 2", () => {
    const prepared = accept('<p class="brand">x</p><p class="brand">y</p>');
    expect(prepared.fragment.referenceTokenIds).toHaveLength(1);
    expect(prepared.attachedTokenCount).toBe(2);
    const [ref] = prepared.fragment.referenceTokenIds!;
    expect(
      prepared.fragment.styleSourceSelections.map((item) => item.values)
    ).toEqual([[ref], [ref]]);
  });

  test("a name given twice on one element attaches once", () => {
    const prepared = accept('<p class="brand brand">x</p>');
    expect(prepared.attachedTokenCount).toBe(1);
    expect(prepared.fragment.styleSourceSelections[0].values).toHaveLength(1);
  });

  test("existing tokens keep class order", () => {
    const prepared = accept(
      '<p class="b2 brand">x</p>',
      withTokens({ brand: {}, b2: {} })
    );
    expect(tokenNames(prepared.fragment, only(prepared.fragment))).toEqual([
      "ref b2",
      "ref brand",
    ]);
  });

  test("order on an element: existing tokens, then new tokens, then the local source; x is listed (R-A1)", () => {
    const prepared = accept(
      '<style>.newa{color:red}</style><p class="newa brand x" style="margin:0">y</p>'
    );
    expect(tokenNames(prepared.fragment, only(prepared.fragment))).toEqual([
      "ref brand",
      "newa",
      "local",
    ]);
    expect(prepared.attachedTokenCount).toBe(1);
    expect(prepared.tokenCount).toBe(1);
    expect(prepared.droppedClassCount).toBe(1);
    expect(prepared.droppedClassNames).toEqual(["x"]);
  });

  test("the plan's table row: b2, newa, brand and x with a style attribute", () => {
    const prepared = accept(
      '<style>.newa{color:red}</style><p class="b2 newa brand x" style="margin:0">y</p>',
      withTokens({ brand: {}, b2: {} })
    );
    expect(tokenNames(prepared.fragment, only(prepared.fragment))).toEqual([
      "ref b2",
      "ref brand",
      "newa",
      "local",
    ]);
    expect(prepared.attachedTokenCount).toBe(2);
    expect(prepared.tokenCount).toBe(1);
    expect(prepared.droppedClassCount).toBe(1);
    expect(prepared.droppedClassNames).toEqual(["x"]);
  });

  test("a name two tokens share is dropped and listed, not refused", () => {
    const prepared = accept(
      '<p class="twice">x</p>',
      withTokens({ twice: { id: undefined } })
    );
    expect(prepared.attachedTokenCount).toBe(0);
    expect(prepared.droppedClassCount).toBe(1);
    expect(prepared.droppedClassNames).toEqual(["twice"]);
    expect(prepared.fragment.referenceTokenIds).toBeUndefined();
  });

  test("a token that is not attachable is dropped and listed, not refused", () => {
    const prepared = accept(
      '<p class="remote">x</p>',
      withTokens({ remote: { attachable: false } })
    );
    expect(prepared.attachedTokenCount).toBe(0);
    expect(prepared.droppedClassNames).toEqual(["remote"]);
  });

  test("a dotted name equal to a token is dropped and not listed (the list holds no dot)", () => {
    const prepared = accept(
      '<p class="card.active">x</p>',
      withTokens({ "card.active": {} })
    );
    expect(prepared.attachedTokenCount).toBe(0);
    expect(prepared.droppedClassCount).toBe(1);
    expect(prepared.droppedClassNames).toEqual([]);
  });

  test("a 65-character name is counted and not listed", () => {
    const name = `a${"b".repeat(64)}`;
    const prepared = accept(`<p class="${name}">x</p>`);
    expect(prepared.droppedClassCount).toBe(1);
    expect(prepared.droppedClassNames).toEqual([]);
  });

  test("21 distinct unknown names list the first 20 and count 21", () => {
    const names = Array.from({ length: 21 }, (_, index) => `n${index}`);
    const prepared = accept(`<p class="${names.join(" ")}">x</p>`);
    expect(prepared.droppedClassCount).toBe(21);
    expect(prepared.droppedClassNames).toEqual(names.slice(0, 20));
  });

  test("compound parts: card attaches and card.active is created", () => {
    const prepared = accept(
      '<style>.card.active{color:red}</style><div class="card active">x</div>',
      withTokens({ card: {} })
    );
    expect(tokenNames(prepared.fragment, only(prepared.fragment))).toEqual([
      "ref card",
      "card.active",
    ]);
    expect(prepared.droppedClassNames).toEqual(["active"]);
  });

  test("nested rules (P6): repeating markup attaches card, drops title and never attaches card__title", () => {
    const prepared = accept(
      '<div class="card"><p class="title">x</p></div>',
      withTokens({ card: {}, card__title: {} })
    );
    const [outer, inner] = prepared.fragment.instances;
    expect(tokenNames(prepared.fragment, outer.id)).toEqual(["ref card"]);
    expect(tokenNames(prepared.fragment, inner.id)).toEqual([]);
    expect(prepared.droppedClassNames).toEqual(["title"]);
    const named = accept(
      '<p class="card__title">x</p>',
      withTokens({ card__title: {} })
    );
    expect(named.attachedTokenCount).toBe(1);
  });

  test("a rule for an existing token's name is still refused token_exists", () => {
    expect(
      refusal('<style>.brand{color:red}</style><p class="brand">x</p>')
    ).toEqual({
      reason: "token_exists",
      detail: "brand",
    });
  });

  test("30 new tokens and 5 attached are accepted; 31 new are refused", () => {
    const existing = ["e0", "e1", "e2", "e3", "e4"];
    const ctx = withTokens(
      Object.fromEntries(existing.map((name) => [name, {}]))
    );
    const html = (count: number) =>
      `<style>${Array.from({ length: count }, (_, index) => `.c${index}{color:red}`).join("")}</style>` +
      `<p class="${Array.from({ length: count }, (_, index) => `c${index}`).join(" ")} ${existing.join(" ")}">x</p>`;
    const prepared = accept(html(30), ctx);
    expect(prepared.tokenCount).toBe(30);
    expect(prepared.attachedTokenCount).toBe(5);
    expect(refusal(html(31), ctx)).toEqual({ reason: "too_many_tokens" });
  });

  test("the prepared fragment fed back to checkAgentFragment is refused data_not_allowed (references come after the check)", () => {
    const prepared = accept('<p class="brand">x</p>');
    expect(checkAgentFragment(prepared.fragment, context)).toMatchObject({
      ok: false,
      refusal: { reason: "data_not_allowed" },
    });
  });

  test("reference ids never equal a fragment source id", () => {
    const fragment: WebstudioFragment = {
      children: [{ type: "id", value: "a" }],
      instances: [
        {
          type: "instance",
          id: "a",
          component: "ws:element",
          tag: "p",
          children: [{ type: "text", value: "x" }],
        },
      ],
      props: [
        {
          id: "a:class",
          instanceId: "a",
          name: "class",
          type: "string",
          value: "brand",
        },
      ],
      dataSources: [],
      resources: [],
      assets: [],
      breakpoints: [{ id: "base", label: "" }],
      styleSources: [{ type: "token", id: "agent-ref-0", name: "fresh" }],
      styleSourceSelections: [{ instanceId: "a", values: ["agent-ref-0"] }],
      styles: [
        {
          styleSourceId: "agent-ref-0",
          breakpointId: "base",
          property: "color",
          value: { type: "keyword", value: "red" },
        },
      ],
    };
    importer.override = () => structuredClone(fragment);
    let prepared;
    try {
      prepared = accept("<p>ignored</p>");
    } finally {
      importer.override = undefined;
    }
    expect(prepared.attachedTokenCount).toBe(1);
    const [reference] = prepared.fragment.referenceTokenIds!;
    expect(reference).not.toBe("agent-ref-0");
    expect(prepared.fragment.styleSourceSelections[0].values).toEqual([
      reference,
      "agent-ref-0",
    ]);
    const ids = prepared.fragment.styleSources.map((source) => source.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("the image fix on insert (plan 2026-12-09, A1-3, R-A5, P2, P3)", () => {
  const fitContent = { type: "keyword", value: "fit-content" };
  const widthsOf = (html: string, ctx: AgentFragmentContext = context) => {
    const { fragment } = accept(html, ctx);
    const image = fragment.instances.find(
      (instance) => instance.component === "Image"
    )!;
    const selection = fragment.styleSourceSelections.find(
      (item) => item.instanceId === image.id
    );
    const local = selection?.values.find(
      (value) =>
        fragment.styleSources.find((source) => source.id === value)?.type ===
        "local"
    );
    return {
      fragment,
      selection: selection?.values ?? [],
      local,
      added: fragment.styles.filter(
        (style) =>
          style.styleSourceId === local &&
          style.property === "width" &&
          JSON.stringify(style.value) === JSON.stringify(fitContent)
      ),
    };
  };
  const baseOf = (fragment: WebstudioFragment) =>
    fragment.breakpoints.find(
      (breakpoint) =>
        breakpoint.minWidth === undefined && breakpoint.maxWidth === undefined
    )!.id;

  test("an inline height adds width: fit-content at the base in the image's local source", () => {
    const { fragment, added } = widthsOf(
      '<img src="asset:img1" alt="" style="height:46px">'
    );
    expect(added).toHaveLength(1);
    expect(added[0].breakpointId).toBe(baseOf(fragment));
    expect(added[0].state).toBeUndefined();
    expect(styleDeclarationAllowed(added[0].property, added[0].value)).toBe(
      true
    );
  });

  test("a height in a new token at a breakpoint and :hover gets the fix there, in a created local source appended last", () => {
    const { fragment, selection, local, added } = widthsOf(
      '<style>@media (max-width: 767px){.pic:hover{height:46px}}</style><img class="pic" src="asset:img1" alt="">'
    );
    expect(local).toBeDefined();
    expect(selection.at(-1)).toBe(local);
    expect(added).toHaveLength(1);
    const breakpoint = fragment.breakpoints.find(
      (item) => item.id === added[0].breakpointId
    );
    expect(breakpoint?.maxWidth).toBe(767);
    expect(added[0].state).toBe(":hover");
  });

  test("block-size triggers; min-height and max-height do not (P3)", () => {
    expect(
      widthsOf('<img src="asset:img1" alt="" style="block-size:46px">').added
    ).toHaveLength(1);
    for (const css of ["min-height:46px", "max-height:46px"]) {
      expect(
        widthsOf(`<img src="asset:img1" alt="" style="${css}">`).added,
        css
      ).toHaveLength(0);
    }
  });

  test("width, inline-size, object-fit or aspect-ratio in the local source, or in a new token at any breakpoint, blocks", () => {
    for (const css of [
      "width:20px",
      "inline-size:20px",
      "object-fit:cover",
      "aspect-ratio:1",
    ]) {
      expect(
        widthsOf(`<img src="asset:img1" alt="" style="height:46px;${css}">`)
          .added,
        css
      ).toHaveLength(0);
      expect(
        widthsOf(
          `<style>@media (max-width: 479px){.w{${css}}}</style><img class="w" src="asset:img1" alt="" style="height:46px">`
        ).added,
        css
      ).toHaveLength(0);
    }
  });

  test("min-width and max-width do not block", () => {
    for (const css of ["min-width:20px", "max-width:50%"]) {
      expect(
        widthsOf(`<img src="asset:img1" alt="" style="height:46px;${css}">`)
          .added,
        css
      ).toHaveLength(1);
    }
  });

  test("a referenced token that sets an image width blocks", () => {
    expect(
      widthsOf(
        '<img class="wide" src="asset:img1" alt="" style="height:46px">',
        {
          ...context,
          existingTokens: tokens({ wide: { setsImageWidth: true } }),
        }
      ).added
    ).toHaveLength(0);
  });

  test("a height only in a referenced token adds nothing", () => {
    const { added, local } = widthsOf(
      '<img class="tall" src="asset:img1" alt="">',
      { ...context, existingTokens: tokens({ tall: {} }) }
    );
    expect(local).toBeUndefined();
    expect(added).toHaveLength(0);
  });

  test("an image with no height, and a div with a height, get nothing", () => {
    expect(
      widthsOf('<img src="asset:img1" alt="" style="margin:0">').added
    ).toHaveLength(0);
    const { fragment } = accept('<div style="height:46px">x</div>');
    expect(fragment.styles.some((style) => style.property === "width")).toBe(
      false
    );
  });
});

describe("code review items 3 and 7", () => {
  test("a height of auto adds no width", () => {
    const { fragment } = accept(
      '<img src="asset:img1" alt="" style="height:auto">'
    );
    expect(fragment.styles.some((style) => style.property === "width")).toBe(
      false
    );
  });

  test("class names split on HTML whitespace only: a no-break space is part of a name", () => {
    const prepared = accept('<p class="brand&nbsp;brand">x</p>');
    expect(prepared.attachedTokenCount).toBe(0);
    expect(prepared.droppedClassCount).toBe(1);
    expect(prepared.droppedClassNames).toEqual([]);
    const tabbed = accept('<p class="brand&#9;x&#12;y">x</p>');
    expect(tabbed.attachedTokenCount).toBe(1);
    expect(tabbed.droppedClassNames).toEqual(["x", "y"]);
  });
});
