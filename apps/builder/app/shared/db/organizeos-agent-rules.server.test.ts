import { describe, expect, test } from "vitest";
import { generateFragmentFromHtml } from "@webstudio-is/project-build/runtime";
import type { DataSource, Instance, Prop } from "@webstudio-is/sdk";
import {
  attributeTypesHtml,
  recordedAttributeTypes,
} from "./__fixtures__/organizeos-agent-attribute-types";
import {
  AGENT_ATTACH_MAX_ELEMENTS,
  AGENT_ATTACHABLE_CLASS_NAME,
  AGENT_ATTRIBUTE_TYPES,
  AGENT_INSERTABLE_TAGS,
  AGENT_REFUSAL_REASONS,
  AGENT_REPORTED_CLASS_NAME,
  AGENT_REPORTED_CLASS_NAMES_MAX,
  IMAGE_FIX_BLOCKERS,
  IMAGE_HEIGHT_PROPERTIES,
  IMAGE_WIDTH_PROPERTIES,
  AGENT_RESERVED_PATH_SEGMENTS,
  AGENT_STYLE_STATES,
  attributeAllowed,
  attributeValueAllowed,
  detailOf,
  holderOf,
  holdsCode,
  holdsData,
  hrefAllowed,
  isInsertableInstance,
  isStaticExpressionText,
  pagePathAllowed,
  parseAssetSource,
  textReplaceable,
} from "./organizeos-agent-rules.server";

const element = (
  tag: string,
  children: Instance["children"] = [],
  extra: Partial<Instance> = {}
): Instance => ({
  type: "instance",
  id: `${tag}-id`,
  component: "ws:element",
  tag,
  children,
  ...extra,
});

const component = (
  name: string,
  children: Instance["children"] = []
): Instance => ({
  type: "instance",
  id: `${name}-id`,
  component: name,
  children,
});

const prop = (
  name: string,
  type: "string" | "number" | "boolean",
  value: string | number | boolean
) => ({ id: "p", instanceId: "i", name, type, value }) as Prop;

describe("elements", () => {
  test("the insertable tags are exactly the spec's list, without picture", () => {
    expect([...AGENT_INSERTABLE_TAGS].sort()).toEqual(
      [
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
      ].sort()
    );
  });

  test("every refused element of the spec is outside the list", () => {
    for (const tag of [
      "script",
      "style",
      "iframe",
      "object",
      "embed",
      "form",
      "input",
      "select",
      "textarea",
      "video",
      "audio",
      "svg",
      "link",
      "meta",
      "base",
      "picture",
      "slot",
      "body",
      "source",
      "img",
    ]) {
      expect(AGENT_INSERTABLE_TAGS.has(tag)).toBe(false);
      expect(isInsertableInstance(element(tag))).toBe(false);
    }
  });

  test("holderOf names the tag of an element and Image for an image", () => {
    expect(holderOf(element("a"))).toBe("a");
    expect(holderOf(component("Image"))).toBe("Image");
    expect(holderOf({ component: "Image", tag: "img" })).toBe(undefined);
    expect(holderOf(component("Box"))).toBe(undefined);
    expect(holderOf({ component: "ws:element" })).toBe(undefined);
  });

  test("an insertable instance is an allowed element or an Image, with no label, name or expression child", () => {
    expect(isInsertableInstance(element("div"))).toBe(true);
    expect(isInsertableInstance(component("Image"))).toBe(true);
    expect(isInsertableInstance({ ...component("Image"), tag: "img" })).toBe(
      false
    );
    expect(isInsertableInstance(element("div", [], { label: "x" }))).toBe(
      false
    );
    expect(isInsertableInstance(element("div", [], { name: "x" }))).toBe(false);
    expect(
      isInsertableInstance(
        element("p", [{ type: "expression", value: "$ws$dataSource$x" }])
      )
    ).toBe(false);
    expect(isInsertableInstance(component("Box"))).toBe(false);
    expect(isInsertableInstance(component("HtmlEmbed"))).toBe(false);
    expect(
      isInsertableInstance({
        ...element("div"),
        dangerouslySetInnerHTML: "x",
      } as Instance)
    ).toBe(false);
  });
});

describe("attributes", () => {
  test("attributeAllowed takes the global list on every holder and the per-tag extras only on their tag", () => {
    expect(attributeAllowed("a", "href")).toBe(true);
    expect(attributeAllowed("div", "href")).toBe(false);
    expect(attributeAllowed("td", "colspan")).toBe(true);
    expect(attributeAllowed("th", "scope")).toBe(true);
    expect(attributeAllowed("tr", "colspan")).toBe(false);
    expect(attributeAllowed("Image", "alt")).toBe(true);
    expect(attributeAllowed("Image", "src")).toBe(true);
    expect(attributeAllowed("ol", "reversed")).toBe(true);
    expect(attributeAllowed("ul", "reversed")).toBe(false);
    expect(attributeAllowed("li", "value")).toBe(true);
    expect(attributeAllowed("details", "open")).toBe(true);
    for (const holder of ["div", "a", "Image", "td", "button"]) {
      for (const name of [
        "id",
        "class",
        "title",
        "lang",
        "dir",
        "role",
        "hidden",
        "tabindex",
        "aria-label",
        "aria-hidden",
      ]) {
        expect(attributeAllowed(holder, name)).toBe(true);
      }
    }
    expect(attributeAllowed("div", "aria-")).toBe(false);
    expect(attributeAllowed("div", "ariaLabel")).toBe(false);
    expect(attributeAllowed("div", "aria-label2")).toBe(false);
    // no holder outside the insertable list takes anything
    expect(attributeAllowed("iframe", "title")).toBe(false);
    expect(attributeAllowed("Box", "title")).toBe(false);
  });

  test("attributeAllowed refuses every name the spec names, on every holder", () => {
    for (const holder of ["div", "a", "Image", "button", "blockquote", "p"]) {
      for (const name of [
        "srcset",
        "ping",
        "background",
        "style",
        "srcdoc",
        "form",
        "name",
        "formaction",
        "onclick",
        "onerror",
        "onClick",
        "data-ws-tag",
        "data-ws-show",
        "data-x",
        "tag",
        "dangerouslySetInnerHTML",
        "cite",
        "type",
        "action",
        "poster",
        "selector",
        "code",
        "__proto__",
        "constructor",
      ]) {
        expect(attributeAllowed(holder, name)).toBe(false);
      }
      if (holder !== "Image") {
        expect(attributeAllowed(holder, "src")).toBe(false);
      }
    }
  });

  test("AGENT_ATTRIBUTE_TYPES matches what the importer emits", () => {
    expect([...AGENT_ATTRIBUTE_TYPES].sort()).toEqual(
      recordedAttributeTypes.map(([key, type]) => [key, type]).sort()
    );
    // and the importer, run again here, still emits those types
    const fragment = generateFragmentFromHtml(attributeTypesHtml);
    for (const emitted of fragment.props) {
      const instance = fragment.instances.find(
        (instance) => instance.id === emitted.instanceId
      );
      const holder = instance === undefined ? undefined : holderOf(instance);
      expect(holder).toBeDefined();
      const expected =
        AGENT_ATTRIBUTE_TYPES.get(`${holder}:${emitted.name}`) ??
        AGENT_ATTRIBUTE_TYPES.get(`*:${emitted.name}`);
      expect(expected).toBe(emitted.type);
    }
  });

  test("attributeValueAllowed accepts the importer's types and values", () => {
    expect(
      attributeValueAllowed("div", "id", prop("id", "string", "intro"))
    ).toBe(true);
    expect(
      attributeValueAllowed("div", "hidden", prop("hidden", "boolean", true))
    ).toBe(true);
    expect(
      attributeValueAllowed("div", "tabindex", prop("tabindex", "number", 0))
    ).toBe(true);
    expect(
      attributeValueAllowed("a", "target", prop("target", "string", "_blank"))
    ).toBe(true);
    expect(
      attributeValueAllowed(
        "Image",
        "loading",
        prop("loading", "string", "lazy")
      )
    ).toBe(true);
    expect(
      attributeValueAllowed("Image", "width", prop("width", "number", 640))
    ).toBe(true);
    expect(
      attributeValueAllowed(
        "div",
        "aria-hidden",
        prop("aria-hidden", "boolean", true)
      )
    ).toBe(true);
    expect(
      attributeValueAllowed(
        "div",
        "aria-level",
        prop("aria-level", "number", 2)
      )
    ).toBe(true);
    expect(
      attributeValueAllowed(
        "div",
        "aria-label",
        prop("aria-label", "string", "x")
      )
    ).toBe(true);
    expect(
      attributeValueAllowed(
        "div",
        "class",
        prop("class", "string", "card card-title")
      )
    ).toBe(true);
  });

  test("attributeValueAllowed refuses a wrong type, a target or loading outside its list, and an id outside its grammar", () => {
    expect(
      attributeValueAllowed("div", "tabindex", prop("tabindex", "string", "0"))
    ).toBe(false);
    expect(
      attributeValueAllowed("div", "hidden", prop("hidden", "string", "hidden"))
    ).toBe(false);
    expect(attributeValueAllowed("div", "id", prop("id", "number", 1))).toBe(
      false
    );
    expect(
      attributeValueAllowed("a", "target", prop("target", "string", "evil"))
    ).toBe(false);
    expect(
      attributeValueAllowed("a", "target", prop("target", "string", "_BLANK"))
    ).toBe(false);
    expect(
      attributeValueAllowed(
        "Image",
        "loading",
        prop("loading", "string", "auto")
      )
    ).toBe(false);
    expect(
      attributeValueAllowed(
        "Image",
        "width",
        prop("width", "number", Number.NaN)
      )
    ).toBe(false);
    expect(
      attributeValueAllowed("Image", "width", prop("width", "number", Infinity))
    ).toBe(false);
    expect(
      attributeValueAllowed("div", "id", prop("id", "string", "1abc"))
    ).toBe(false);
    expect(
      attributeValueAllowed("div", "id", prop("id", "string", "a b"))
    ).toBe(false);
    expect(
      attributeValueAllowed("div", "id", prop("id", "string", "a".repeat(65)))
    ).toBe(false);
    expect(
      attributeValueAllowed("div", "class", prop("class", "string", "a{b"))
    ).toBe(false);
    expect(
      attributeValueAllowed(
        "div",
        "title",
        prop("title", "string", "x".repeat(2001))
      )
    ).toBe(false);
    // the value's own type must match its declared type
    expect(
      attributeValueAllowed("div", "title", {
        id: "p",
        instanceId: "i",
        name: "title",
        type: "string",
        value: 1,
      } as unknown as Prop)
    ).toBe(false);
    expect(
      attributeValueAllowed("div", "title", {
        id: "p",
        instanceId: "i",
        name: "title",
        type: "expression",
        value: "x",
      } as Prop)
    ).toBe(false);
    expect(
      attributeValueAllowed("div", "onclick", prop("onclick", "string", "x"))
    ).toBe(false);
  });
});

describe("hrefAllowed", () => {
  test("accepts https, http, mailto, tel, a root path and a fragment", () => {
    for (const href of [
      "https://example.org/x",
      "http://example.org",
      "HTTPS://example.org",
      "mailto:a@b.org",
      "tel:+15551234567",
      "/donate",
      "/",
      "/a?b=c#d",
      "#top",
    ]) {
      expect(hrefAllowed(href)).toBe(true);
    }
  });

  test("refuses scripts however they are spelled", () => {
    for (const href of [
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      "java\tscript:alert(1)",
      "java\nscript:x",
      " javascript:x",
      "javascript&colon;x",
      "vbscript:x",
      "data:text/html,x",
      "\u0000javascript:x",
      "javascript :x",
    ]) {
      expect(hrefAllowed(href)).toBe(false);
    }
  });

  test("refuses what urlMayRun would allow", () => {
    for (const href of [
      "sms:123",
      "//evil.example",
      "/\\evil.example",
      "page.html",
      "?q=1",
      "https://",
      `https://example.org/${"x".repeat(2049)}`,
      "https://example.org\\x",
      "",
      "ftp://example.org",
    ]) {
      expect(hrefAllowed(href)).toBe(false);
    }
  });
});

describe("parseAssetSource", () => {
  test("reads asset:<id> only", () => {
    expect(parseAssetSource("asset:abc_1-2")).toBe("abc_1-2");
    for (const value of [
      "asset:",
      "asset:a b",
      "ASSET:x",
      " asset:x",
      "asset:x/../y",
      `asset:${"a".repeat(65)}`,
      "https://x/y.png",
      "data:image/png;base64,x",
      "/assets/x.png",
    ]) {
      expect(parseAssetSource(value)).toBe(undefined);
    }
  });
});

describe("pagePathAllowed", () => {
  test("accepts static paths", () => {
    for (const path of ["/about", "/get-involved/volunteer", "/a1/b-2"]) {
      expect(pagePathAllowed(path)).toBe(true);
    }
  });

  test("refuses patterns, reserved prefixes and the platform's own paths", () => {
    for (const path of [
      "about",
      "/",
      "",
      "/About",
      "/a_b",
      "/a/",
      "/a//b",
      "/blog/:slug",
      "/x/*",
      "/x?y",
      "/s",
      "/s/x",
      "/build",
      "/build/x",
      "/assets/x",
      "/api/x",
      "/donate",
      "/shop/x",
      "/login",
      "/checkout",
      `/${"a".repeat(200)}`,
    ]) {
      expect(pagePathAllowed(path)).toBe(false);
    }
    expect([...AGENT_RESERVED_PATH_SEGMENTS].sort()).toEqual(
      ["api", "assets", "build", "s"].sort()
    );
  });
});

describe("isStaticExpressionText", () => {
  test("accepts one JSON string literal only", () => {
    expect(isStaticExpressionText(JSON.stringify('Hi "x"'))).toBe(true);
    expect(isStaticExpressionText(JSON.stringify("</script>${x}"))).toBe(true);
    expect(isStaticExpressionText('""')).toBe(true);
    for (const expression of [
      '"a" + b',
      "`t`",
      "$ws$dataSource$x",
      "1",
      "null",
      '"" + "x"',
      '""x',
      ' "x"',
      '"x" ',
      "'x'",
      "",
      undefined,
    ]) {
      expect(isStaticExpressionText(expression)).toBe(false);
    }
  });
});

describe("textReplaceable", () => {
  test("an element with text only, among the insertable tags, the text tags and Text, Heading and Box", () => {
    const text = [{ type: "text" as const, value: "x" }];
    expect(textReplaceable(element("p", text))).toBe(true);
    expect(textReplaceable(element("p", []))).toBe(true);
    expect(textReplaceable(component("Text", text))).toBe(true);
    expect(textReplaceable(component("Heading", text))).toBe(true);
    expect(textReplaceable(component("Box", text))).toBe(true);
    expect(textReplaceable(element("time", text))).toBe(true);
    expect(textReplaceable(element("label", text))).toBe(true);
    expect(textReplaceable(element("p", text, { label: "Lead" }))).toBe(true);
  });

  test("refuses child elements, expression children and every other component", () => {
    expect(
      textReplaceable(
        element("p", [
          { type: "text", value: "x" },
          { type: "id", value: "strong" },
        ])
      )
    ).toBe(false);
    expect(
      textReplaceable(
        component("Text", [{ type: "expression", value: "$ws$dataSource$x" }])
      )
    ).toBe(false);
    expect(textReplaceable(component("HtmlEmbed"))).toBe(false);
    expect(textReplaceable(component("Image"))).toBe(false);
    expect(textReplaceable(element("script", []))).toBe(false);
    expect(textReplaceable(element("style", []))).toBe(false);
    expect(textReplaceable(element("textarea", []))).toBe(false);
  });
});

describe("holdsData and holdsCode", () => {
  const noData = { props: new Map(), dataSources: new Map() };

  test("holdsData: forms, blocks, collections, bound text, bound props and scoped data", () => {
    for (const name of [
      "ResourceForm",
      "WebhookForm",
      "Form",
      "ws:collection",
      "ws:block",
      "@organizeos/site-components:SignupForm",
    ]) {
      expect(holdsData(component(name), noData)).toBe(true);
    }
    expect(
      holdsData(
        element("div", [{ type: "expression", value: "$ws$dataSource$x" }]),
        noData
      )
    ).toBe(true);
    for (const type of [
      "expression",
      "parameter",
      "resource",
      "action",
      "animationAction",
    ]) {
      expect(
        holdsData(element("div"), {
          props: new Map([
            [
              "p",
              {
                id: "p",
                instanceId: "div-id",
                name: "x",
                type,
                value: "x",
              } as unknown as Prop,
            ],
          ]),
          dataSources: new Map(),
        })
      ).toBe(true);
    }
    expect(
      holdsData(element("div"), {
        props: new Map(),
        dataSources: new Map([
          [
            "v",
            {
              id: "v",
              type: "variable",
              name: "v",
              scopeInstanceId: "div-id",
              value: { type: "string", value: "x" },
            } as DataSource,
          ],
        ]),
      })
    ).toBe(true);
  });

  test("holdsData: a plain div with string props does not", () => {
    expect(
      holdsData(element("div"), {
        props: new Map([
          ["p", { ...prop("title", "string", "x"), instanceId: "div-id" }],
        ]),
        dataSources: new Map(),
      })
    ).toBe(false);
  });

  test("holdsCode: only inert components are free of code", () => {
    for (const name of [
      "HtmlEmbed",
      "MarkdownEmbed",
      "ContentEmbed",
      "JsonLd",
      "HeadSlot",
      "HeadLink",
      "HeadMeta",
      "HeadTitle",
      "XmlNode",
      "YouTube",
      "Vimeo",
      "Slot",
      "@organizeos/site-components:SignupForm",
      "Something:Unknown",
    ]) {
      expect(holdsCode(component(name))).toBe(true);
    }
    expect(holdsCode(element("iframe"))).toBe(true);
    expect(holdsCode(element("script"))).toBe(true);
    for (const instance of [
      element("div"),
      element("time"),
      component("Image"),
      component("Box"),
      component("Text"),
      component("Heading"),
      component("Link"),
    ]) {
      expect(holdsCode(instance)).toBe(false);
    }
  });
});

describe("detailOf and states", () => {
  test("detailOf keeps names and drops anything else", () => {
    for (const value of [
      "iframe",
      "aria-label",
      "backgroundImage",
      "--brand",
      "ws:element",
    ]) {
      expect(detailOf(value)).toBe(value);
    }
    for (const value of ["a b", "<x>", "https://x", "a".repeat(65), ""]) {
      expect(detailOf(value)).toBe(undefined);
    }
  });

  test("the style states are exactly the spec's list", () => {
    expect([...AGENT_STYLE_STATES].sort()).toEqual(
      [
        ":hover",
        ":focus",
        ":focus-visible",
        ":focus-within",
        ":active",
        ":visited",
        "::before",
        "::after",
      ].sort()
    );
  });
});

describe("the adversarial review", () => {
  test("2. br, hr and Image hold no children", () => {
    for (const instance of [
      element("br", [{ type: "text", value: "x" }]),
      element("hr", [{ type: "id", value: "y" }]),
      component("Image", [{ type: "text", value: "x" }]),
    ]) {
      expect(isInsertableInstance(instance)).toBe(false);
    }
    expect(isInsertableInstance(element("hr"))).toBe(true);
  });

  test("10. rel takes known tokens only", () => {
    expect(
      attributeValueAllowed(
        "a",
        "rel",
        prop("rel", "string", "noopener nofollow")
      )
    ).toBe(true);
    for (const value of ["evil", "noopener evil", "", "NOOPENER"]) {
      expect(
        attributeValueAllowed("a", "rel", prop("rel", "string", value))
      ).toBe(false);
    }
  });
});

describe("token reuse and the image fix (plan 2026-12-09, A1-1)", () => {
  test("the reasons are 33 distinct names, the two new ones after too_many_tokens", () => {
    expect(AGENT_REFUSAL_REASONS).toHaveLength(33);
    expect(new Set(AGENT_REFUSAL_REASONS).size).toBe(33);
    const at = AGENT_REFUSAL_REASONS.indexOf("too_many_tokens");
    expect(AGENT_REFUSAL_REASONS.slice(at + 1, at + 3)).toEqual([
      "token_not_allowed",
      "token_not_detachable",
    ]);
  });

  test("the class name patterns accept ordinary names and refuse a dot, a space, 65 characters and nothing", () => {
    for (const pattern of [
      AGENT_ATTACHABLE_CLASS_NAME,
      AGENT_REPORTED_CLASS_NAME,
    ]) {
      for (const name of ["hero-title", "card__title", "_x"]) {
        expect(pattern.test(name), name).toBe(true);
      }
      for (const name of ["card.active", "a b", "a".repeat(65), ""]) {
        expect(pattern.test(name), name).toBe(false);
      }
    }
    expect(AGENT_REPORTED_CLASS_NAME.test("9col")).toBe(true);
    expect(AGENT_ATTACHABLE_CLASS_NAME.test("9col")).toBe(false);
    expect(AGENT_REPORTED_CLASS_NAMES_MAX).toBe(20);
  });

  test("the limits and the image property sets", () => {
    expect(AGENT_ATTACH_MAX_ELEMENTS).toBe(50);
    expect([...IMAGE_WIDTH_PROPERTIES]).toEqual(["width", "inlineSize"]);
    expect([...IMAGE_FIX_BLOCKERS]).toEqual([
      "width",
      "inlineSize",
      "objectFit",
      "aspectRatio",
    ]);
    expect([...IMAGE_HEIGHT_PROPERTIES]).toEqual(["height", "blockSize"]);
  });
});
