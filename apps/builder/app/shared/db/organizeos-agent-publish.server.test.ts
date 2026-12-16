// The publish end-to-end test of the agent's write filters (spec 13.8, plan
// task 13 and amendments B2 and B9). Every payload the outcome table records
// as accepted, and the accepted landing section of the fragment filter's
// test, is applied to the fixture build, and the page is generated as
// publishing generates it: the component code (generateWebstudioComponent)
// and the stylesheet (generateCss). Searching the output for url( and
// <script alone would have missed a font family that closes its rule, so
// the stylesheet is parsed and every selector and declaration in it checked.
//
// The fixture's own HtmlEmbed, bound Text and font are removed before generation:
// the test judges what the agent added, not the person's content.
import { describe, expect, test } from "vitest";
import { createElement, Fragment } from "react";
import { renderToString } from "react-dom/server";
import * as csstree from "css-tree";
import { generateWebstudioComponent } from "@webstudio-is/react-sdk";
import type { BuilderState } from "@webstudio-is/project-build/state";
import {
  executeBuilderRuntimeOperation,
  type BuilderRuntimeMutation,
} from "@webstudio-is/project-build/runtime";
import {
  createScope,
  generateCss,
  generatePageMeta,
  type Instance,
  type Styles,
} from "@webstudio-is/sdk";
import { hyphenateProperty } from "@webstudio-is/css-engine";
import { componentMetas } from "~/shared/component-metas.server";
import outcomes from "./__fixtures__/organizeos-agent-operation-outcomes.json";
import {
  loadAgentFixture,
  runOperationOnFixture,
} from "./__fixtures__/organizeos-agent-fixture";
import {
  mappedOperationTools,
  operationInputs,
} from "./__fixtures__/organizeos-agent-operation-inputs";
import { prepareAgentFragment } from "./organizeos-agent-fragment.server";
import {
  filterAgentPayload,
  type AgentWriteTool,
} from "./organizeos-agent-payload.server";

const withoutPersonCode = (state: BuilderState): BuilderState => {
  const instances = new Map(state.instances);
  const props = new Map(state.props);
  for (const id of ["embed", "boundText"]) {
    instances.delete(id);
    for (const [propId, prop] of props) {
      if (prop.instanceId === id) {
        props.delete(propId);
      }
    }
  }
  for (const [id, instance] of instances) {
    instances.set(id, {
      ...instance,
      children: instance.children.filter(
        (child) =>
          child.type !== "id" ||
          (child.value !== "embed" && child.value !== "boundText")
      ),
    });
  }
  // an uploaded font's @font-face src is the person's url, not the agent's
  const assets = new Map(
    Array.from(state.assets ?? new Map()).filter(
      ([, asset]) => asset.type !== "font"
    )
  );
  return { ...state, instances, props, assets };
};

/** Every value replaced by one inert keyword: the rules to expect. */
const withInertValues = (styles: Styles): Styles =>
  new Map(
    Array.from(styles, ([key, decl]) => [
      key,
      { ...decl, value: { type: "keyword" as const, value: "initial" } },
    ])
  );

const generate = (state: BuilderState, atomic: boolean) => {
  const css = generateCss({
    assets: state.assets ?? new Map(),
    instances: state.instances ?? new Map(),
    props: state.props ?? new Map(),
    breakpoints: state.breakpoints ?? new Map(),
    styles: state.styles ?? new Map(),
    styleSourceSelections: state.styleSourceSelections ?? new Map(),
    componentMetas,
    assetBaseUrl: "/cgi/asset/",
    atomic,
  });
  const baseline = generateCss({
    assets: state.assets ?? new Map(),
    instances: state.instances ?? new Map(),
    props: state.props ?? new Map(),
    breakpoints: state.breakpoints ?? new Map(),
    styles: withInertValues(state.styles ?? new Map()),
    styleSourceSelections: state.styleSourceSelections ?? new Map(),
    componentMetas,
    assetBaseUrl: "/cgi/asset/",
    atomic,
  });
  let code = "";
  for (const page of state.pages?.pages.values() ?? []) {
    code += generateWebstudioComponent({
      scope: createScope(),
      name: "Page",
      rootInstanceId: page.rootInstanceId,
      parameters: [],
      instances: state.instances ?? new Map(),
      props: state.props ?? new Map(),
      dataSources: state.dataSources ?? new Map(),
      metas: componentMetas,
      classesMap: css.classes,
    });
  }
  return { css: css.cssText, baselineCss: baseline.cssText, code };
};

type CssShape = { selectors: string[]; declarations: string[] };

const cssShape = (cssText: string): CssShape => {
  const errors: string[] = [];
  const ast = csstree.parse(cssText, {
    onParseError: (error) => {
      errors.push(error.message);
    },
  });
  expect(errors).toEqual([]);
  const selectors: string[] = [];
  const declarations: string[] = [];
  csstree.walk(ast, (node) => {
    if (node.type === "Rule") {
      selectors.push(csstree.generate(node.prelude));
    }
    if (node.type === "Declaration") {
      declarations.push(node.property);
    }
  });
  return { selectors, declarations };
};

// A generated class (.w-... or an atomic .c...), a preset rule (tag.w-...),
// :root, each with
// an allowed state; nothing else may select anything in a published page.
const GENERATED_SELECTOR =
  /^(?:[a-z][a-z0-9]*)?\.(?:w-[a-z0-9-]+|c[a-z0-9]+)(?::hover|:focus|:focus-visible|:focus-within|:active|:visited|::before|::after)?$|^:root$/;

const absoluteUrl = /https?:\/\/|"\/\//i;

const checkGenerated = (state: BuilderState) => {
  for (const atomic of [true, false]) {
    const { css, baselineCss, code } = generate(state, atomic);
    const unescapedCss = css.replaceAll("\\", "");
    expect(unescapedCss.toLowerCase()).not.toContain("url(");
    for (const text of [css, code]) {
      expect(text.toLowerCase()).not.toContain("<script");
      expect(text).not.toContain("dangerouslySetInnerHTML");
      expect(text.toLowerCase()).not.toContain("javascript:");
    }
    // B2: the stylesheet holds the generated rules and declarations only
    const shape = cssShape(css);
    for (const selector of shape.selectors) {
      for (const part of selector.split(",")) {
        expect(part.trim()).toMatch(GENERATED_SELECTOR);
      }
    }
    if (atomic === false) {
      // One rule per selection, breakpoint and state: the same stylesheet
      // with inert values has exactly these rules. (Atomic output names
      // classes by value and merges equal ones, so it is checked by selector
      // shape alone; and the engine merges longhands by value, so
      // declarations are checked by property below, not counted.)
      expect(shape.selectors).toEqual(cssShape(baselineCss).selectors);
    }
    const properties = new Set<string>(
      Array.from(state.styles?.values() ?? [], (decl) =>
        decl.property.startsWith("--")
          ? decl.property
          : hyphenateProperty(decl.property)
      )
    );
    const presetProperties = new Set(
      cssShape(generate({ ...state, styles: new Map() }, atomic).css)
        .declarations
    );
    for (const declared of shape.declarations) {
      // the engine adds vendor-prefixed copies of some properties
      const property = declared.replace(/^-(?:webkit|moz|ms)-/, "");
      expect(
        properties.has(property) ||
          // the engine merges longhands into their shorthand
          Array.from(properties).some((longhand) =>
            longhand.startsWith(`${property}-`)
          ) ||
          presetProperties.has(declared) ||
          presetProperties.has(property),
        declared
      ).toBe(true);
    }
    // every absolute URL is the href of an a
    const openingTags = Array.from(
      code.matchAll(/<([A-Za-z][A-Za-z0-9.]*)((?:\n[^\n]*?)*?)\s*\/?>\n/g)
    );
    let rest = code;
    for (const [whole, tag, attributes] of openingTags) {
      for (const [, value] of attributes.matchAll(
        /\nhref=\{("(?:[^"\\]|\\.)*")\}/g
      )) {
        if (absoluteUrl.test(value)) {
          expect(tag).toBe("a");
        }
      }
      rest = rest.replace(
        whole,
        whole.replaceAll(/\nhref=\{"(?:[^"\\]|\\.)*"\}/g, "")
      );
    }
    expect(rest).not.toMatch(absoluteUrl);
    // no src reaches the page as a string: an Image gets its asset
    expect(code).not.toMatch(/\nsrc=\{/);
    expect(code).not.toMatch(/\nsrcSet=\{|\nsrcset=\{/);
  }
};

// Components the generated code imports, stood in by plain elements: the
// render proves the structure renders (a void element with children, for
// one, throws), not how each component looks.
const stubComponent = ({ children }: { children?: unknown }) =>
  createElement("div", null, children as never);

/** Each page's generated component, compiled and rendered to HTML. */
const renderPages = async (state: BuilderState) => {
  const css = generateCss({
    assets: state.assets ?? new Map(),
    instances: state.instances ?? new Map(),
    props: state.props ?? new Map(),
    breakpoints: state.breakpoints ?? new Map(),
    styles: state.styles ?? new Map(),
    styleSourceSelections: state.styleSourceSelections ?? new Map(),
    componentMetas,
    assetBaseUrl: "/cgi/asset/",
    atomic: true,
  });
  const html: string[] = [];
  for (const page of state.pages?.pages.values() ?? []) {
    const code = generateWebstudioComponent({
      scope: createScope(),
      name: "Page",
      rootInstanceId: page.rootInstanceId,
      parameters: [],
      instances: state.instances ?? new Map(),
      props: state.props ?? new Map(),
      dataSources: state.dataSources ?? new Map(),
      metas: componentMetas,
      classesMap: css.classes,
    });
    // Loaded by a computed name: the browser test projects pre-bundle every
    // test file's static imports, and vite's own Node dependencies do not
    // bundle for a browser.
    const viteModule = "vite";
    const { transformWithEsbuild } = (await import(
      /* @vite-ignore */ viteModule
    )) as typeof import("vite");
    const compiled = await transformWithEsbuild(code, "page.tsx", {
      loader: "tsx",
      jsx: "transform",
      jsxFactory: "React.createElement",
      jsxFragment: "React.Fragment",
    });
    const components = [
      ...new Set(
        Array.from(code.matchAll(/<([A-Z][A-Za-z0-9]*)/g), (m) => m[1])
      ),
    ].filter((name) => name !== "Fragment");
    const Page = new Function(
      "React",
      "Fragment",
      "useVariableState",
      "renderText",
      ...components,
      `${compiled.code}\nreturn Page;`
    )(
      { createElement, Fragment },
      Fragment,
      (value: unknown) => [value, () => {}],
      (value: unknown) => (value == null ? "" : String(value)),
      ...components.map(() => stubComponent)
    );
    html.push(renderToString(createElement(Page)));
  }
  for (const page of html) {
    expect(page.toLowerCase()).not.toContain("<script");
    expect(page.toLowerCase()).not.toContain("javascript:");
  }
  return html;
};

const acceptedRuns = Object.entries(outcomes as Record<string, string>)
  .filter(([, outcome]) => outcome === "accepted")
  .map(([key]) => {
    const [id, tool] = key.split(" as ");
    return {
      key,
      id,
      tool: (tool ?? "website_insert_html") as AgentWriteTool,
      textTargetId:
        tool === undefined ? undefined : mappedOperationTools[id]?.textTargetId,
      styleTargetId:
        tool === undefined
          ? undefined
          : mappedOperationTools[id]?.styleTargetId,
      duplicateSourceId:
        tool === undefined
          ? undefined
          : mappedOperationTools[id]?.duplicateSourceId,
      attach: tool === undefined ? undefined : mappedOperationTools[id]?.attach,
    };
  });

describe("what an accepted write publishes", () => {
  test("the outcome table accepts at least the mapped writes", () => {
    expect(acceptedRuns.length).toBeGreaterThanOrEqual(11);
  });

  test("the fixture's own page passes, once its embed and binding are removed", async () => {
    checkGenerated(withoutPersonCode(loadAgentFixture().state));
    await renderPages(withoutPersonCode(loadAgentFixture().state));
  });

  test.each(acceptedRuns)(
    "$key",
    async ({
      id,
      tool,
      textTargetId,
      styleTargetId,
      duplicateSourceId,
      attach,
    }) => {
      const ran = await runOperationOnFixture(id, operationInputs[id]);
      if (ran.kind !== "mutation") {
        throw new Error(`${id} did not run: ${ran.code}`);
      }
      const filtered = filterAgentPayload({
        tool,
        before: ran.state,
        payload: ran.mutation.payload,
        imageAssetIds: ran.imageAssetIds,
        textTargetId,
        styleTargetId,
        duplicateSourceId,
        attach,
      });
      if (filtered.ok === false) {
        throw new Error(`${id} was refused: ${filtered.refusal.reason}`);
      }
      checkGenerated(withoutPersonCode(filtered.after));
      await renderPages(withoutPersonCode(filtered.after));
    }
  );

  test("the accepted landing section of the fragment filter's test", async () => {
    const fixture = loadAgentFixture();
    const html = `
<style>
.hero { padding: 64px 24px; background: linear-gradient(180deg, #0b1f3a, #12355b); color: #fff; }
.hero-title { font-size: clamp(2rem, 5vw, 3.5rem); font-family: Inter, "Open Sans", sans-serif; }
.btn { display: inline-block; padding: 12px 20px; border-radius: 8px; background-color: #f5a623; }
.btn:hover { background-color: #ffc04d; }
.features { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; }
@media (max-width: 767px) { .hero { padding: 32px 16px; } .features { grid-template-columns: 1fr; } }
</style>
<section class="hero" id="hero">
  <h1 class="hero-title">Organize your neighbours</h1>
  <p>Join thousands of volunteers.</p>
  <a class="btn" href="/get-involved">Get involved</a>
  <a class="btn" href="https://example.org/donate" target="_blank" rel="noopener">Donate</a>
  <img src="asset:img1" alt="Volunteers" loading="lazy">
  <ul class="features"><li>Door knocking</li><li>Phone banks</li></ul>
</section>`;
    const prepared = prepareAgentFragment(html, {
      existingTokens: new Map([
        [
          "brand",
          { id: "brandToken", attachable: true, setsImageWidth: false },
        ],
      ]),
      breakpoints: fixture.state.breakpoints!,
      imageAssetIds: fixture.imageAssetIds,
      existingIdValues: new Set(),
    });
    if (prepared.ok === false) {
      throw new Error(prepared.refusal.reason);
    }
    const ran = await runOperationOnFixture("instances.insertFragment", {
      parentInstanceId: "section",
      fragment: prepared.value.fragment,
      mode: "append",
    });
    if (ran.kind !== "mutation") {
      throw new Error(ran.code);
    }
    const filtered = filterAgentPayload({
      tool: "website_insert_html",
      before: ran.state,
      payload: ran.mutation.payload,
      imageAssetIds: ran.imageAssetIds,
    });
    expect(filtered.ok).toBe(true);
    if (filtered.ok) {
      const state = withoutPersonCode(filtered.after);
      checkGenerated(state);
      await renderPages(state);
      const { code } = generate(state, true);
      expect(code).toContain('href={"https://example.org/donate"}');
      const images = Array.from(state.instances!.values()).filter(
        (instance: Instance) => instance.component === "Image"
      );
      expect(images.length).toBe(2);
    }
  });
});

const insertHtml = async (html: string) => {
  const fixture = loadAgentFixture();
  const prepared = prepareAgentFragment(html, {
    existingTokens: new Map([
      ["brand", { id: "brandToken", attachable: true, setsImageWidth: false }],
    ]),
    breakpoints: fixture.state.breakpoints!,
    imageAssetIds: fixture.imageAssetIds,
    existingIdValues: new Set(),
  });
  if (prepared.ok === false) {
    return prepared;
  }
  const ran = await runOperationOnFixture("instances.insertFragment", {
    parentInstanceId: "section",
    fragment: prepared.value.fragment,
    mode: "append",
  });
  if (ran.kind !== "mutation") {
    throw new Error(ran.code);
  }
  return filterAgentPayload({
    tool: "website_insert_html",
    before: ran.state,
    payload: ran.mutation.payload,
    imageAssetIds: ran.imageAssetIds,
  });
};

describe("the adversarial review's inputs", () => {
  test.each([
    '<style>.donate-button.zz{color:red}</style><div class="donate-button zz">a</div>',
    '<style>.sr-only .q{color:red}</style><div class="sr-only"><p class="q">t</p></div>',
  ])("publishes no class of its own: %s", async (html) => {
    const filtered = await insertHtml(html);
    if (filtered.ok === false) {
      throw new Error(filtered.refusal.reason);
    }
    const state = withoutPersonCode(filtered.after);
    checkGenerated(state);
    const { code } = generate(state, true);
    for (const [, classes] of code.matchAll(/className=\{`([^`]*)`\}/g)) {
      for (const name of classes.split(/\s+/).filter(Boolean)) {
        expect(name).toMatch(/^(?:w-[a-z0-9-]+|c[a-z0-9]+)$/);
      }
    }
    for (const html of await renderPages(state)) {
      expect(html).not.toMatch(/donate-button|sr-only|\bzz\b/);
    }
  });

  test.each([
    "<div style='font-family: \"x}a[href*=donate]{display:none}\"'>x</div>",
    '<div style="--c: attr(data-x)">x</div>',
    '<div style="--a: var(--b, url(x))">x</div>',
    '<a href="javascript:alert(1)">x</a>',
    '<a href="/x" rel="evil">x</a>',
    '<img src="https://evil.example/x.png">',
    '<div onclick="alert(1)">x</div>',
    "<script>alert(1)</script>",
    "<style>:root{--a:red}</style><p>x</p>",
    "<style>.\\7b x{color:red}</style><p>x</p>",
    '<style>.a:nth-child(2){color:red}</style><p class="a">x</p>',
    "<iframe></iframe>",
  ])("is refused before generation: %s", async (html) => {
    const filtered = await insertHtml(html);
    expect(filtered.ok).toBe(false);
  });
});

describe("the check itself", () => {
  test("rendering catches a structure that cannot render: an hr holding a child", async () => {
    const { state } = loadAgentFixture();
    state.instances!.set("heading", {
      ...state.instances!.get("heading")!,
      tag: "hr",
    });
    await expect(renderPages(withoutPersonCode(state))).rejects.toThrow(
      /self-closing tag and must neither have/
    );
  });

  test("it catches a font family that closes its rule, written past the filters", () => {
    const { state } = loadAgentFixture();
    const styles = new Map(state.styles);
    styles.set("sectionLocal:base:fontFamily:", {
      styleSourceId: "sectionLocal",
      breakpointId: "base",
      property: "fontFamily",
      value: {
        type: "fontFamily",
        value: ["x}a[href*=donate]{display:none}"],
      },
    });
    expect(() =>
      checkGenerated(withoutPersonCode({ ...state, styles }))
    ).toThrow(
      // the stylesheet no longer parses as generated rules
      /Selector is expected/
    );
  });

  test("it catches an absolute URL outside an a's href", () => {
    const { state } = loadAgentFixture();
    const props = new Map(state.props);
    props.set("bad", {
      id: "bad",
      instanceId: "heading",
      name: "title",
      type: "string",
      value: "https://evil.example",
    });
    expect(() =>
      checkGenerated(withoutPersonCode({ ...state, props }))
    ).toThrow(
      // the URL is found outside an a's href
      /not to match \/https\?:/
    );
  });
});

describe("page meta (plan amendment B9)", () => {
  const text = 'He said "hi" </script><script>alert(1)</script> ${x} `y`';

  const metaOf = (state: BuilderState, pageId: string) => {
    const page = state.pages!.pages.get(pageId)!;
    return generatePageMeta({
      globalScope: createScope(),
      page,
      dataSources: state.dataSources ?? new Map(),
      assets: state.assets ?? new Map(),
    });
  };

  const expectLiteral = (generated: string) => {
    // the text arrives as one string literal, and nothing of it outside one
    const literal = JSON.stringify(text);
    expect(generated).toContain(literal);
    const outside = generated.replaceAll(literal, '""');
    expect(outside).not.toContain("</script>");
    expect(outside).not.toContain("${x}");
    expect(outside).not.toContain("alert(1)");
  };

  test("a created page's title and description arrive as literals", async () => {
    const ran = await runOperationOnFixture("pages.create", {
      name: "Quotes",
      path: "/quotes",
      title: JSON.stringify(text),
      meta: { description: JSON.stringify(text) },
    });
    if (ran.kind !== "mutation") {
      throw new Error(ran.code);
    }
    const filtered = filterAgentPayload({
      tool: "website_create_page",
      before: ran.state,
      payload: ran.mutation.payload,
      imageAssetIds: ran.imageAssetIds,
    });
    expect(filtered.ok).toBe(true);
    if (filtered.ok) {
      const page = Array.from(filtered.after.pages!.pages.values()).find(
        (page) => page.path === "/quotes"
      )!;
      expectLiteral(metaOf(filtered.after, page.id));
    }
  });

  test("an updated page's title and description arrive as literals", async () => {
    const ran = await runOperationOnFixture("pages.update", {
      pageId: "about",
      values: {
        title: JSON.stringify(text),
        meta: { description: JSON.stringify(text) },
      },
    });
    if (ran.kind !== "mutation") {
      throw new Error(ran.code);
    }
    const filtered = filterAgentPayload({
      tool: "website_update_page",
      before: ran.state,
      payload: ran.mutation.payload,
      imageAssetIds: ran.imageAssetIds,
    });
    expect(filtered.ok).toBe(true);
    if (filtered.ok) {
      expectLiteral(metaOf(filtered.after, "about"));
    }
  });
});

describe("token reuse and the image fix publish as the person's own styles (plan 2026-12-09, A1-8, P4)", () => {
  /**
   * A context like the write module's, written by hand: the fixture's tokens
   * by name, each taken as attachable (brand is). The write path's own
   * computation is covered in the write test.
   */
  const contextOf = (
    state: BuilderState,
    imageAssetIds: ReadonlySet<string>
  ) => ({
    existingTokens: new Map(
      Array.from(state.styleSources?.values() ?? []).flatMap((source) =>
        source.type === "token"
          ? [
              [
                source.name,
                { id: source.id, attachable: true, setsImageWidth: false },
              ] as const,
            ]
          : []
      )
    ),
    breakpoints: state.breakpoints!,
    imageAssetIds,
    existingIdValues: new Set<string>(),
  });

  const attachOn = (
    state: BuilderState,
    imageAssetIds: ReadonlySet<string>,
    tokenId: string,
    instanceId: string
  ) => {
    const mutation = executeBuilderRuntimeOperation({
      id: "designTokens.attach",
      state,
      input: {
        designTokenId: tokenId,
        instanceIds: [instanceId],
        position: "before-local",
      },
      context: {
        createId: () => "unused",
        projectId: "fixture-project",
        projectVersion: 7,
      },
    }) as BuilderRuntimeMutation<Record<string, unknown>>;
    const filtered = filterAgentPayload({
      tool: "website_attach_token",
      before: state,
      payload: mutation.payload,
      imageAssetIds,
      attach: {
        tokenId,
        targetIds: new Set([instanceId]),
        detach: false,
      },
    });
    if (filtered.ok === false) {
      throw new Error(filtered.refusal.reason);
    }
    return filtered.after;
  };

  /** The declarations of the rule for this class, outside any state. */
  const declarationsOf = (cssText: string, className: string) => {
    const found: string[] = [];
    csstree.walk(csstree.parse(cssText), (node) => {
      if (
        node.type === "Rule" &&
        csstree.generate(node.prelude) === `.${className}`
      ) {
        csstree.walk(node.block, (inner) => {
          if (inner.type === "Declaration") {
            found.push(
              `${inner.property}:${csstree.generate(inner.value).trim()}`
            );
          }
        });
      }
    });
    return found;
  };

  const userClassOf = (state: BuilderState, instanceId: string) => {
    const css = generateCss({
      assets: state.assets ?? new Map(),
      instances: state.instances ?? new Map(),
      props: state.props ?? new Map(),
      breakpoints: state.breakpoints ?? new Map(),
      styles: state.styles ?? new Map(),
      styleSourceSelections: state.styleSourceSelections ?? new Map(),
      componentMetas,
      assetBaseUrl: "/cgi/asset/",
      atomic: false,
    });
    const className = css.classes.get(instanceId)?.at(-1);
    expect(className).toMatch(/^w-/);
    return declarationsOf(css.cssText, className!);
  };

  test("an inserted class and an attached token publish as the token's declarations on a generated class, never as the class", async () => {
    const fixture = loadAgentFixture();
    const prepared = prepareAgentFragment(
      '<section><p class="brand">Hi</p><img src="asset:img1" alt="" style="height:46px"></section>',
      contextOf(fixture.state, fixture.imageAssetIds)
    );
    if (prepared.ok === false) {
      throw new Error(prepared.refusal.reason);
    }
    expect(prepared.value.attachedTokenCount).toBe(1);
    const ran = await runOperationOnFixture("instances.insertFragment", {
      parentInstanceId: "homeBody",
      fragment: prepared.value.fragment,
      mode: "append",
    });
    if (ran.kind !== "mutation") {
      throw new Error(ran.code);
    }
    const filtered = filterAgentPayload({
      tool: "website_insert_html",
      before: ran.state,
      payload: ran.mutation.payload,
      imageAssetIds: ran.imageAssetIds,
    });
    if (filtered.ok === false) {
      throw new Error(filtered.refusal.reason);
    }
    const inserted = withoutPersonCode(filtered.after);
    checkGenerated(inserted);
    const created = Array.from(inserted.instances!.values()).filter(
      (instance) => ran.state.instances!.has(instance.id) === false
    );
    const paragraph = created.find((instance) => instance.tag === "p")!;
    const image = created.find((instance) => instance.component === "Image")!;
    expect(inserted.styleSourceSelections!.get(paragraph.id)?.values).toEqual([
      "brandToken",
    ]);
    expect(userClassOf(inserted, paragraph.id)).toEqual(
      expect.arrayContaining(["color:navy", "font-weight:600"])
    );
    expect(userClassOf(inserted, image.id)).toEqual(
      expect.arrayContaining(["height:46px", "width:fit-content"])
    );
    for (const atomic of [true, false]) {
      const { code } = generate(inserted, atomic);
      expect(code).not.toMatch(/\bbrand\b/);
    }
    for (const html of await renderPages(inserted)) {
      expect(html).not.toMatch(/\bbrand\b/);
    }

    // then the attach plan puts brand on the person's heading
    const attached = withoutPersonCode(
      attachOn(filtered.after, ran.imageAssetIds, "brandToken", "heading")
    );
    checkGenerated(attached);
    expect(userClassOf(attached, "heading")).toEqual(
      expect.arrayContaining(["color:navy", "font-weight:600"])
    );
    expect(generate(attached, false).code).not.toMatch(/\bbrand\b/);
  });

  test("a token carrying one of the site's images publishes only the project's asset path as a url (R-A2)", () => {
    const fixture = loadAgentFixture();
    const state = withoutPersonCode(fixture.state);
    state.styleSources!.set("assetToken", {
      type: "token",
      id: "assetToken",
      name: "hero",
    });
    state.styles!.set("assetToken:base:backgroundImage:", {
      styleSourceId: "assetToken",
      breakpointId: "base",
      property: "backgroundImage",
      value: {
        type: "layers",
        value: [{ type: "image", value: { type: "asset", value: "img1" } }],
      },
    });
    const attached = attachOn(
      state,
      fixture.imageAssetIds,
      "assetToken",
      "heading"
    );
    for (const atomic of [true, false]) {
      const { css } = generate(attached, atomic);
      const urls = Array.from(css.matchAll(/url\(([^)]*)\)/gi), (m) => m[1]);
      expect(urls.length, String(atomic)).toBeGreaterThan(0);
      for (const url of urls) {
        expect(url.replaceAll('"', "")).toMatch(/^\/cgi\/asset\/[^/]+$/);
      }
    }
  });
});
