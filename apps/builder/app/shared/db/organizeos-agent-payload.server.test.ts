import { describe, expect, test } from "vitest";
import type { BuilderPatchChange } from "@webstudio-is/project-build/contracts";
import {
  executeBuilderRuntimeOperation,
  type BuilderRuntimeMutation,
} from "@webstudio-is/project-build/runtime";
import {
  serializeData,
  serializePages,
  serializeStyles,
  serializeStyleSourceSelections,
} from "@webstudio-is/project-build/persistence";
import type { BuilderState } from "@webstudio-is/project-build/state";
import type { Instance, Prop } from "@webstudio-is/sdk";
import { loadAgentFixture } from "./__fixtures__/organizeos-agent-fixture";
import { prepareAgentFragment } from "./organizeos-agent-fragment.server";
import { AGENT_ATTACH_ASSET_IMAGES } from "./organizeos-agent-styles.server";
import {
  AGENT_WRITABLE_NAMESPACES,
  filterAgentPayload,
  type AgentAttachOption,
  type AgentSnapshotContent,
  type AgentWriteTool,
} from "./organizeos-agent-payload.server";

const catalogId = "6f1c3a2e-0b4d-5c8e-9a1f-2b3c4d5e6f70";

let ids = 0;
const context = () => ({
  createId: () => `new${(ids += 1)}`,
  projectId: "fixture-project",
  projectVersion: 7,
});

const run = (
  state: BuilderState,
  id: string,
  input: unknown
): BuilderPatchChange[] =>
  (
    executeBuilderRuntimeOperation({
      id,
      state,
      input,
      context: context(),
    }) as BuilderRuntimeMutation<Record<string, unknown>>
  ).payload;

const filterAs = (
  payload: BuilderPatchChange[],
  tool: AgentWriteTool = "website_insert_html",
  extra: {
    state?: BuilderState;
    textTargetId?: string;
    styleTargetId?: string;
    duplicateSourceId?: string;
    restoreFrom?: AgentSnapshotContent;
    attach?: AgentAttachOption;
  } = {}
) => {
  const fixture = loadAgentFixture();
  const result = filterAgentPayload({
    tool,
    before: extra.state ?? fixture.state,
    payload,
    imageAssetIds: fixture.imageAssetIds,
    textTargetId: extra.textTargetId,
    styleTargetId: extra.styleTargetId,
    duplicateSourceId: extra.duplicateSourceId,
    restoreFrom: extra.restoreFrom,
    attach: extra.attach,
  });
  return result.ok ? "accepted" : result.refusal;
};

const filter = filterAs;

const change = (
  namespace: string,
  patches: BuilderPatchChange["patches"]
): BuilderPatchChange => ({ namespace, patches }) as BuilderPatchChange;

const add = (path: Array<string | number>, value: unknown) => ({
  op: "add" as const,
  path,
  value,
});
const replace = (path: Array<string | number>, value: unknown) => ({
  op: "replace" as const,
  path,
  value,
});
const remove = (path: Array<string | number>) => ({
  op: "remove" as const,
  path,
});

const div = (id: string, children: Instance["children"] = []): Instance => ({
  type: "instance",
  id,
  component: "ws:element",
  tag: "div",
  children,
});

/** A state with one more div under the section, for tests that need a plain element. */
const withPlainDiv = (extraProps: Prop[] = []) => {
  const { state } = loadAgentFixture();
  state.instances!.set("plain", div("plain", [{ type: "text", value: "x" }]));
  const section = state.instances!.get("section")!;
  state.instances!.set("section", {
    ...section,
    children: [...section.children, { type: "id", value: "plain" }],
  });
  for (const prop of extraProps) {
    state.props!.set(prop.id, prop);
  }
  return state;
};

describe("rule 1: namespaces", () => {
  test("refuses a write to each refused namespace", () => {
    const cases: Array<[string, unknown]> = [
      ["breakpoints", { id: "bpNew", label: "x", minWidth: 1234 }],
      [
        "dataSources",
        {
          id: "v",
          type: "variable",
          name: "v",
          value: { type: "string", value: "x" },
        },
      ],
      [
        "resources",
        { id: "r", name: "r", method: "get", url: '"https://x"', headers: [] },
      ],
      ["assets", { id: "a", type: "image" }],
      ["assetFolders", { id: "f", name: "f" }],
      ["projectSettings", {}],
      ["marketplaceProduct", {}],
    ];
    for (const [namespace, value] of cases) {
      expect(filter([change(namespace, [add(["x"], value)])])).toEqual({
        reason: "change_not_allowed",
        detail: namespace,
      });
    }
    expect(AGENT_WRITABLE_NAMESPACES).toEqual([
      "pages",
      "instances",
      "props",
      "styles",
      "styleSources",
      "styleSourceSelections",
    ]);
  });

  test("refuses an unknown namespace and a malformed payload", () => {
    expect(filter([change("evil", [add(["x"], 1)])])).toMatchObject({
      reason: "change_not_allowed",
    });
    expect(
      filter([{ namespace: "instances", patches: [{ op: "move" }] } as never])
    ).toMatchObject({ reason: "change_not_allowed" });
  });
});

describe("rule 3 and 4: root replaces and patches that do not apply", () => {
  test("refuses a root replace outside the restore", () => {
    const { state } = loadAgentFixture();
    expect(
      filter([change("instances", [replace([], state.instances)])])
    ).toEqual({ reason: "change_not_allowed", detail: "root" });
  });

  test("refuses a patch that does not apply", () => {
    expect(
      filter([change("instances", [replace(["missing", "tag"], "div")])])
    ).toEqual({ reason: "change_not_allowed", detail: "patch" });
  });
});

describe("rule 6: catalog ids", () => {
  test("refuses a removed catalog id", () => {
    const state = withPlainDiv([
      {
        id: catalogId,
        instanceId: "plain",
        name: "title",
        type: "string",
        value: "x",
      },
    ]);
    expect(
      filter([change("props", [remove([catalogId])])], undefined, { state })
    ).toEqual({
      reason: "change_not_allowed",
      detail: "catalog",
    });
  });
});

describe("rule 7: pages", () => {
  test("refuses a pages change to the home page setting, the site's custom code, a page's code or auth, and a folder", () => {
    for (const patch of [
      replace(["homePageId"], "about"),
      add(["meta", "code"], "<script>alert(1)</script>"),
      add(["pages", "about", "meta", "code"], "x"),
      add(["pages", "about", "meta", "auth"], {
        method: "basic",
        login: "a",
        password: "b",
      }),
      add(
        ["pages", "about", "meta", "custom"],
        [{ property: "x", content: "y" }]
      ),
      add(["folders", "root", "children", 2], "about"),
      add(["redirects"], [{ old: "/a", new: "https://evil.example" }]),
    ]) {
      for (const tool of [
        "website_insert_html",
        "website_update_page",
        "website_create_page",
      ] as const) {
        expect(filter([change("pages", [patch])], tool)).toMatchObject({
          reason: "change_not_allowed",
        });
      }
    }
  });

  test("refuses an expression as a title or description", () => {
    for (const title of ["$ws$dataSource$abc", '"a" + "b"', "`x`", "1"]) {
      expect(
        filter(
          [change("pages", [replace(["pages", "about", "title"], title)])],
          "website_update_page"
        )
      ).toEqual({ reason: "change_not_allowed", detail: "pages" });
    }
    expect(
      filter(
        [
          change("pages", [
            replace(["pages", "about", "meta", "description"], "system.x"),
          ]),
        ],
        "website_update_page"
      )
    ).toEqual({ reason: "change_not_allowed", detail: "pages" });
  });

  test("accepts a static title, description, name and path on update_page", () => {
    expect(
      filter(
        [
          change("pages", [
            replace(["pages", "about", "title"], JSON.stringify("Who we are")),
            replace(
              ["pages", "about", "meta", "description"],
              JSON.stringify("Who")
            ),
            replace(["pages", "about", "name"], "Who"),
            replace(["pages", "about", "path"], "/who-we-are"),
          ]),
        ],
        "website_update_page"
      )
    ).toBe("accepted");
  });

  test("refuses a pattern path, a reserved prefix and a platform path", () => {
    for (const path of [
      "/blog/:slug",
      "/x/*",
      "/api/x",
      "/s/x",
      "/donate",
      "/shop/x",
      "/login",
    ]) {
      expect(
        filter(
          [change("pages", [replace(["pages", "about", "path"], path)])],
          "website_update_page"
        )
      ).toEqual({ reason: "path_not_allowed" });
    }
  });

  test("refuses a change to the home page's path", () => {
    expect(
      filter(
        [change("pages", [replace(["pages", "home", "path"], "/home")])],
        "website_update_page"
      )
    ).toEqual({ reason: "path_not_allowed" });
  });

  test("refuses changing a bound title or a pattern path (a person's binding)", () => {
    const { state } = loadAgentFixture();
    const about = state.pages!.pages.get("about")!;
    state.pages!.pages.set("about", {
      ...about,
      title: "$ws$dataSource$pageVar",
      path: "/about/:slug",
    });
    expect(
      filter(
        [
          change("pages", [
            replace(["pages", "about", "title"], JSON.stringify("x")),
          ]),
        ],
        "website_update_page",
        { state }
      )
    ).toEqual({ reason: "change_not_allowed", detail: "pages" });
    expect(
      filter(
        [change("pages", [replace(["pages", "about", "path"], "/about-us")])],
        "website_update_page",
        { state }
      )
    ).toEqual({ reason: "change_not_allowed", detail: "pages" });
  });

  test("accepts pages.create's real payload, with a description", () => {
    const { state } = loadAgentFixture();
    const payload = run(state, "pages.create", {
      name: "Team",
      path: "/team",
      title: JSON.stringify("Team"),
      meta: { description: JSON.stringify("Our team") },
    });
    expect(filter(payload, "website_create_page")).toBe("accepted");
    // the same payload is refused under any other tool
    expect(filter(payload, "website_insert_html")).toMatchObject({
      reason: "change_not_allowed",
    });
    expect(filter(payload, "website_update_page")).toMatchObject({
      reason: "change_not_allowed",
    });
  });

  test("refuses a created page with a pattern path, an expression title or extra fields", () => {
    const { state } = loadAgentFixture();
    expect(
      filter(
        run(state, "pages.create", { name: "Blog", path: "/blog/:slug" }),
        "website_create_page"
      )
    ).toEqual({ reason: "path_not_allowed" });
    expect(
      filter(
        run(state, "pages.create", {
          name: "Bound",
          path: "/bound",
          title: '"a" + "b"',
        }),
        "website_create_page"
      )
    ).toEqual({ reason: "change_not_allowed", detail: "pages" });
    expect(
      filter(
        run(state, "pages.create", {
          name: "Code",
          path: "/code",
          meta: { excludePageFromSearch: "true" },
        }),
        "website_create_page"
      )
    ).toEqual({ reason: "change_not_allowed", detail: "pages" });
  });

  test("refuses a body instance outside create_page, and a created root that is not an empty body", () => {
    const body = {
      type: "instance",
      id: "b2",
      component: "ws:element",
      tag: "body",
      children: [],
    };
    expect(filter([change("instances", [add(["b2"], body)])])).toEqual({
      reason: "tag_not_allowed",
      detail: "body",
    });
    const { state } = loadAgentFixture();
    const payload = run(state, "pages.create", { name: "Team", path: "/team" });
    const rootId = (
      payload.find((entry) => entry.namespace === "instances")!.patches[0] as {
        path: string[];
      }
    ).path[0];
    const tampered = payload.map((entry) =>
      entry.namespace === "instances"
        ? change("instances", [
            add([rootId], {
              type: "instance",
              id: rootId,
              component: "ws:element",
              tag: "body",
              children: [{ type: "text", value: "x" }],
            }),
          ])
        : entry
    );
    expect(filter(tampered, "website_create_page")).toMatchObject({
      reason: "tag_not_allowed",
    });
  });
});

describe("rules 8 to 10: instances", () => {
  test("judges a deep path, not only the top-level record", () => {
    expect(
      filter([change("instances", [replace(["heading", "tag"], "iframe")])])
    ).toEqual({ reason: "change_not_allowed", detail: "instances" });
    expect(
      filter([
        change("instances", [replace(["heading", "component"], "HtmlEmbed")]),
      ])
    ).toEqual({ reason: "change_not_allowed", detail: "instances" });
    expect(
      filter([change("instances", [add(["heading", "label"], "Script")])])
    ).toEqual({ reason: "change_not_allowed", detail: "instances" });
    expect(
      filter([
        change("instances", [
          add(["para", "children", 0], {
            type: "expression",
            value: "$ws$dataSource$pageVar",
          }),
        ]),
      ])
    ).toEqual({ reason: "change_not_allowed", detail: "instances" });
  });

  test("refuses a new instance outside the insert list", () => {
    for (const instance of [
      { ...div("n1"), tag: "iframe" },
      { ...div("n1"), component: "HtmlEmbed", tag: undefined },
      { ...div("n1"), label: "x" },
      { ...div("n1"), children: [{ type: "expression", value: "1" }] },
    ]) {
      expect(
        filter([
          change("instances", [
            add(["n1"], instance),
            add(["section", "children", 0], { type: "id", value: "n1" }),
          ]),
        ])
      ).toMatchObject({ reason: "tag_not_allowed" });
    }
  });

  test("refuses a record whose id is not its key", () => {
    expect(
      filter([
        change("instances", [
          add(["n1"], div("other")),
          add(["section", "children", 0], { type: "id", value: "n1" }),
        ]),
      ])
    ).toEqual({ reason: "change_not_allowed", detail: "instances" });
  });

  test("accepts a new element under an existing one", () => {
    expect(
      filter([
        change("instances", [
          add(["n1"], div("n1", [{ type: "text", value: "x" }])),
          add(["section", "children", 0], { type: "id", value: "n1" }),
        ]),
      ])
    ).toBe("accepted");
  });

  test("accepts a move of an existing person-made element", () => {
    expect(
      filter([
        change("instances", [
          remove(["section", "children", 4]),
          add(["homeBody", "children", 2], { type: "id", value: "box" }),
        ]),
      ])
    ).toBe("accepted");
    const { state } = loadAgentFixture();
    expect(
      filter(
        run(state, "instances.move", {
          moves: [{ instanceId: "heading", parentInstanceId: "homeBody" }],
        }),
        "website_move_element"
      )
    ).toBe("accepted");
  });

  test("refuses moving an element whose subtree holds code (an embed)", () => {
    expect(
      filter([
        change("instances", [
          remove(["section", "children", 6]),
          add(["homeBody", "children", 2], { type: "id", value: "embed" }),
        ]),
      ])
    ).toEqual({ reason: "element_holds_code" });
  });

  test("refuses a reference that duplicates an element, and one that orphans it", () => {
    expect(
      filter([
        change("instances", [
          add(["para", "children", 2], { type: "id", value: "box" }),
        ]),
      ])
    ).toEqual({ reason: "change_not_allowed", detail: "instances" });
    expect(
      filter([change("instances", [remove(["section", "children", 7])])])
    ).toEqual({ reason: "change_not_allowed", detail: "instances" });
  });

  test("refuses a delete of an element that scopes a variable, and of a form with no scoped data", () => {
    const { state } = loadAgentFixture();
    expect(
      filter(
        run(state, "instances.delete", { instanceIds: ["scoped"] }),
        "website_delete_element"
      )
    ).toEqual({ reason: "change_not_allowed", detail: "dataSources" });
    expect(
      filter(
        [
          change("instances", [
            remove(["section", "children", 8]),
            remove(["resourceForm"]),
          ]),
          change("props", [remove(["resourceFormAction"])]),
        ],
        "website_delete_element"
      )
    ).toEqual({ reason: "element_holds_data" });
    expect(
      filter(
        run(state, "instances.delete", { instanceIds: ["signup"] }),
        "website_delete_element"
      )
    ).toEqual({ reason: "element_holds_data" });
  });

  test("accepts the real delete of a plain element and of an embed", () => {
    const { state } = loadAgentFixture();
    expect(
      filter(
        run(state, "instances.delete", { instanceIds: ["para"] }),
        "website_delete_element"
      )
    ).toBe("accepted");
    expect(
      filter(
        run(state, "instances.delete", { instanceIds: ["embed"] }),
        "website_delete_element"
      )
    ).toBe("accepted");
  });

  test("refuses removing a page's root", () => {
    expect(
      filter([change("instances", [remove(["aboutBody"])])])
    ).toMatchObject({ reason: "change_not_allowed" });
  });

  test("set_text may replace text only on its target", () => {
    const payload = [
      change("instances", [
        replace(["heading", "children"], [{ type: "text", value: "Hi" }]),
      ]),
    ];
    expect(
      filter(payload, "website_set_text", { textTargetId: "heading" })
    ).toBe("accepted");
    expect(
      filter(payload, "website_set_text", { textTargetId: "aboutText" })
    ).toEqual({ reason: "change_not_allowed", detail: "instances" });
    expect(filter(payload, "website_insert_html")).toEqual({
      reason: "change_not_allowed",
      detail: "instances",
    });
    const { state } = loadAgentFixture();
    expect(
      filter(
        run(state, "instances.setTextContent", {
          operation: "set",
          instanceId: "heading",
          text: "Hello there",
          mode: "text",
        }),
        "website_set_text",
        { textTargetId: "heading" }
      )
    ).toBe("accepted");
  });

  test("set_text refuses an element with child elements or bound text", () => {
    expect(
      filter(
        [
          change("instances", [
            replace(["para", "children"], [{ type: "text", value: "Hi" }]),
          ]),
        ],
        "website_set_text",
        { textTargetId: "para" }
      )
    ).toEqual({ reason: "element_has_children" });
    expect(
      filter(
        [
          change("instances", [
            replace(["boundText", "children"], [{ type: "text", value: "Hi" }]),
          ]),
        ],
        "website_set_text",
        { textTargetId: "boundText" }
      )
    ).toEqual({ reason: "element_has_children" });
    expect(
      filter(
        [
          change("instances", [
            replace(
              ["heading", "children"],
              [{ type: "expression", value: "$ws$dataSource$pageVar" }]
            ),
          ]),
        ],
        "website_set_text",
        { textTargetId: "heading" }
      )
    ).toEqual({ reason: "change_not_allowed", detail: "instances" });
  });
});

describe("rules 11 and 12: props", () => {
  // props of existing elements are set_attributes' to change
  const filter = (
    payload: BuilderPatchChange[],
    _tool?: AgentWriteTool,
    extra: { state?: BuilderState } = {}
  ) => filterAs(payload, "website_set_attributes", extra);

  const titleProp = (instanceId: string, value = "x") => ({
    id: "newProp",
    instanceId,
    name: "title",
    type: "string",
    value,
  });

  test("refuses a prop on a holder outside the allowlist", () => {
    expect(
      filter([change("props", [add(["newProp"], titleProp("box"))])])
    ).toEqual({ reason: "element_not_editable" });
    for (const name of ["data-ws-tag", "tag"]) {
      expect(
        filter([
          change("props", [
            add(["newProp"], {
              id: "newProp",
              instanceId: "box",
              name,
              type: "string",
              value: "iframe",
            }),
          ]),
        ])
      ).toEqual({ reason: "element_not_editable" });
    }
    expect(
      filter([change("props", [add(["newProp"], titleProp("embed"))])])
    ).toEqual({ reason: "element_not_editable" });
  });

  test("refuses an attribute outside the holder's list, and data-ws-tag on an element", () => {
    for (const name of [
      "data-ws-tag",
      "tag",
      "onclick",
      "style",
      "srcdoc",
      "src",
    ]) {
      expect(
        filter([
          change("props", [
            add(["newProp"], {
              id: "newProp",
              instanceId: "heading",
              name,
              type: "string",
              value: "x",
            }),
          ]),
        ])
      ).toEqual({ reason: "attribute_not_allowed", detail: name });
    }
  });

  test("refuses a prop replaced with type action, expression or resource", () => {
    for (const type of ["action", "expression", "resource", "json", "page"]) {
      expect(
        filter([
          change("props", [
            replace(["linkHref"], {
              id: "linkHref",
              instanceId: "link",
              name: "href",
              type,
              value: type === "action" ? [] : "x",
            }),
          ]),
        ])
      ).toMatchObject({ reason: "attribute_value_not_allowed" });
    }
  });

  test("refuses an href outside the link rule, and accepts one inside it", () => {
    expect(
      filter([
        change("props", [
          replace(["linkHref", "value"], "javascript:alert(1)"),
        ]),
      ])
    ).toEqual({ reason: "link_not_allowed" });
    expect(
      filter([change("props", [replace(["linkHref", "value"], "/donate-now")])])
    ).toBe("accepted");
  });

  test("refuses a changed prop that moves to another element or changes its name", () => {
    expect(
      filter([
        change("props", [replace(["linkHref", "instanceId"], "heading")]),
      ])
    ).toEqual({ reason: "change_not_allowed", detail: "props" });
    expect(
      filter([change("props", [replace(["linkHref", "name"], "title")])])
    ).toEqual({ reason: "change_not_allowed", detail: "props" });
  });

  test("refuses removing a prop from a block", () => {
    expect(filter([change("props", [remove(["signupFormId"])])])).toEqual({
      reason: "element_not_editable",
    });
  });

  test("refuses changing or removing a bound prop (a person's binding)", () => {
    const state = withPlainDiv([
      {
        id: "boundTitle",
        instanceId: "plain",
        name: "title",
        type: "expression",
        value: "$ws$dataSource$pageVar",
      },
    ]);
    expect(
      filter(
        [
          change("props", [
            replace(["boundTitle"], {
              id: "boundTitle",
              instanceId: "plain",
              name: "title",
              type: "string",
              value: "x",
            }),
          ]),
        ],
        undefined,
        { state }
      )
    ).toEqual({ reason: "element_holds_data" });
    expect(
      filter([change("props", [remove(["boundTitle"])])], undefined, { state })
    ).toEqual({ reason: "element_holds_data" });
  });

  test("image sources: an asset of this project only, with width, height and alt from the same asset", () => {
    const { state } = loadAgentFixture();
    const payload = run(state, "instances.updateProps", {
      updates: [
        { instanceId: "image", name: "src", type: "asset", value: "img1" },
      ],
    });
    expect(filter(payload, "website_set_attributes")).toBe("accepted");
    expect(
      filter([
        change("props", [
          replace(["imageSrc"], {
            id: "imageSrc",
            instanceId: "image",
            name: "src",
            type: "string",
            value: "https://evil.example/x.png",
          }),
        ]),
      ])
    ).toEqual({ reason: "image_source_not_allowed" });
    expect(
      filter([change("props", [replace(["imageSrc", "value"], "font1")])])
    ).toEqual({ reason: "image_not_found" });
    expect(
      filter([
        change("props", [
          add(["w"], {
            id: "w",
            instanceId: "image",
            name: "width",
            type: "asset",
            value: "other",
          }),
        ]),
      ])
    ).toEqual({ reason: "image_not_found" });
    expect(
      filter([
        change("props", [
          add(["w"], {
            id: "w",
            instanceId: "link",
            name: "width",
            type: "asset",
            value: "img1",
          }),
        ]),
      ])
    ).toMatchObject({ reason: "attribute_not_allowed" });
  });
});

describe("rules 13 to 15: styles", () => {
  test("refuses a token restyle and a new :root selection", () => {
    expect(
      filter([
        change("styles", [
          add(["brandToken:base:color:"], {
            styleSourceId: "brandToken",
            breakpointId: "base",
            property: "color",
            value: { type: "keyword", value: "red" },
          }),
        ]),
      ])
    ).toEqual({ reason: "change_not_allowed", detail: "styles" });
    expect(
      filter([change("styles", [remove(["brandToken:base:color:"])])])
    ).toEqual({ reason: "change_not_allowed", detail: "styles" });
    expect(
      filter([
        change("styleSourceSelections", [
          add([":root"], { instanceId: ":root", values: ["sectionLocal"] }),
        ]),
      ])
    ).toEqual({ reason: "root_style_not_allowed" });
  });

  test("refuses renaming or changing a style source, and removing a token", () => {
    expect(
      filter([change("styleSources", [replace(["brandToken", "name"], "x")])])
    ).toEqual({ reason: "change_not_allowed", detail: "styleSources" });
    expect(filter([change("styleSources", [remove(["brandToken"])])])).toEqual({
      reason: "change_not_allowed",
      detail: "styleSources",
    });
  });

  test("refuses a new token with an existing token's name, and a 31st", () => {
    expect(
      filter([
        change("styleSources", [
          add(["t1"], { type: "token", id: "t1", name: "brand" }),
        ]),
      ])
    ).toEqual({ reason: "token_exists", detail: "brand" });
    const tokens = Array.from({ length: 31 }, (_, index) =>
      add([`t${index}`], { type: "token", id: `t${index}`, name: `t${index}` })
    );
    expect(filter([change("styleSources", tokens)])).toEqual({
      reason: "too_many_tokens",
    });
  });

  test("refuses selecting a local source of another element", () => {
    expect(
      filter([
        change("styleSourceSelections", [
          add(["heading"], { instanceId: "heading", values: ["sectionLocal"] }),
        ]),
      ])
    ).toEqual({
      reason: "change_not_allowed",
      detail: "styleSourceSelections",
    });
  });

  test("accepts a new element with a local style and an existing token attached", () => {
    expect(
      filter([
        change("instances", [
          add(["n1"], div("n1", [{ type: "text", value: "x" }])),
          add(["section", "children", 0], { type: "id", value: "n1" }),
        ]),
        change("styleSources", [add(["l1"], { type: "local", id: "l1" })]),
        change("styleSourceSelections", [
          add(["n1"], { instanceId: "n1", values: ["brandToken", "l1"] }),
        ]),
        change("styles", [
          add(["l1:bp767:color:"], {
            styleSourceId: "l1",
            breakpointId: "bp767",
            property: "color",
            value: { type: "keyword", value: "red" },
          }),
        ]),
      ])
    ).toBe("accepted");
  });

  test("refuses a style with a url value, a bad state, and one on a breakpoint the site lacks", () => {
    const style = (extra: Record<string, unknown>) => {
      const decl = {
        styleSourceId: "sectionLocal",
        breakpointId: "base",
        property: "color",
        value: { type: "keyword", value: "red" },
        ...extra,
      } as {
        styleSourceId: string;
        breakpointId: string;
        property: string;
        state?: string;
      };
      return add(
        [
          `${decl.styleSourceId}:${decl.breakpointId}:${decl.property}:${decl.state ?? ""}`,
        ],
        decl
      );
    };
    expect(
      filter([
        change("styles", [
          style({
            property: "backgroundImage",
            value: {
              type: "layers",
              value: [
                { type: "image", value: { type: "url", url: "https://x" } },
              ],
            },
          }),
        ]),
      ])
    ).toEqual({ reason: "style_not_allowed", detail: "backgroundImage" });
    expect(
      filter([
        change("styles", [
          style({
            property: "fontFamily",
            value: {
              type: "fontFamily",
              value: ["x}a[href*=donate]{display:none}"],
            },
          }),
        ]),
      ])
    ).toEqual({ reason: "style_not_allowed", detail: "fontFamily" });
    expect(
      filter([change("styles", [style({ state: ":nth-child(2)" })])])
    ).toEqual({ reason: "state_not_allowed" });
    expect(
      filter([change("styles", [style({ breakpointId: "bpNew" })])])
    ).toEqual({ reason: "breakpoint_not_found" });
    expect(
      filter([
        change("breakpoints", [
          add(["bpNew"], { id: "bpNew", label: "x", minWidth: 1234 }),
        ]),
        change("styles", [style({ breakpointId: "bpNew" })]),
      ])
    ).toEqual({ reason: "change_not_allowed", detail: "breakpoints" });
    expect(
      filter([
        change("styles", [
          add(["sectionLocal:base:color:"], {
            styleSourceId: "other",
            breakpointId: "base",
            property: "color",
            value: { type: "keyword", value: "red" },
          }),
        ]),
      ])
    ).toEqual({ reason: "change_not_allowed", detail: "styles" });
  });
});

describe("whole operations", () => {
  test("accepts the insert of a filtered landing section", () => {
    const fixture = loadAgentFixture();
    const prepared = prepareAgentFragment(
      '<style>.hero{padding:32px}@media (max-width: 767px){.hero{padding:16px}}</style><section class="hero"><h2>Join us</h2><p>Text <a href="/join-us">link</a></p><img src="asset:img1" alt="x"></section>',
      {
        existingTokens: new Map([
          [
            "brand",
            { id: "brandToken", attachable: true, setsImageWidth: false },
          ],
        ]),
        breakpoints: fixture.state.breakpoints!,
        imageAssetIds: fixture.imageAssetIds,
        existingIdValues: new Set(),
      }
    );
    if (prepared.ok === false) {
      throw new Error(JSON.stringify(prepared.refusal));
    }
    const payload = run(fixture.state, "instances.insertFragment", {
      parentInstanceId: "section",
      fragment: prepared.value.fragment,
      mode: "append",
    });
    expect(filter(payload, "website_insert_html")).toBe("accepted");
  });

  test("refuses a duplicate of a person-made element outside the insert list", () => {
    const { state } = loadAgentFixture();
    expect(
      filter(
        run(state, "instances.duplicateAfterItself", {
          sourceInstanceId: "box",
          parentInstanceId: "section",
        }),
        "website_duplicate_element"
      )
    ).toMatchObject({ reason: "tag_not_allowed" });
  });
});

describe("the restore exemption", () => {
  const snapshotOf = (state: BuilderState): AgentSnapshotContent => ({
    pages: serializePages(state.pages!),
    instances: serializeData(state.instances!),
    props: serializeData(state.props!),
    styles: serializeStyles(state.styles!),
    styleSources: serializeData(state.styleSources!),
    styleSourceSelections: serializeStyleSourceSelections(
      state.styleSourceSelections!
    ),
  });

  const restorePayload = (state: BuilderState): BuilderPatchChange[] =>
    AGENT_WRITABLE_NAMESPACES.map((namespace) =>
      change(namespace, [replace([], structuredClone(state[namespace]))])
    );

  test("a six-namespace root-replace payload built from the snapshot is accepted with the restore tool", () => {
    const { state } = loadAgentFixture();
    const restoreFrom = snapshotOf(state);
    const current = withPlainDiv();
    expect(
      filter(restorePayload(state), "website_restore_snapshot", {
        state: current,
        restoreFrom,
      })
    ).toBe("accepted");
  });

  test("anything else is refused", () => {
    const { state } = loadAgentFixture();
    const restoreFrom = snapshotOf(state);
    const altered = restorePayload(state);
    (altered[1].patches[0] as { value: Map<string, Instance> }).value.set(
      "x",
      div("x")
    );
    expect(
      filter(altered, "website_restore_snapshot", { restoreFrom })
    ).toEqual({ reason: "change_not_allowed", detail: "restore" });
    expect(
      filter(restorePayload(state), "website_insert_html", { restoreFrom })
    ).toEqual({ reason: "change_not_allowed", detail: "root" });
    expect(filter(restorePayload(state), "website_restore_snapshot")).toEqual({
      reason: "change_not_allowed",
      detail: "restore",
    });
    expect(
      filter(restorePayload(state).slice(0, 5), "website_restore_snapshot", {
        restoreFrom,
      })
    ).toEqual({ reason: "change_not_allowed", detail: "restore" });
    expect(
      filter(
        [
          ...restorePayload(state),
          change("dataSources", [replace([], state.dataSources)]),
        ],
        "website_restore_snapshot",
        { restoreFrom }
      )
    ).toEqual({ reason: "change_not_allowed", detail: "dataSources" });
    const twoPatches = restorePayload(state);
    twoPatches[0].patches.push(replace(["homePageId"], "about"));
    expect(
      filter(twoPatches, "website_restore_snapshot", { restoreFrom })
    ).toEqual({ reason: "change_not_allowed", detail: "restore" });
  });
});

describe("classes through the payload filter", () => {
  const classProp = (instanceId: string, value: string) => ({
    id: "classProp",
    instanceId,
    name: "class",
    type: "string",
    value,
  });

  test("set_attributes may not add or change a class", () => {
    expect(
      filter(
        [change("props", [add(["classProp"], classProp("heading", "card"))])],
        "website_set_attributes"
      )
    ).toEqual({ reason: "attribute_not_allowed", detail: "class" });
    for (const tool of [
      "website_duplicate_element",
      "website_move_element",
      "website_set_text",
    ] as const) {
      expect(
        filter(
          [change("props", [add(["classProp"], classProp("heading", "card"))])],
          tool
        )
      ).toEqual({ reason: "attribute_not_allowed", detail: "class" });
    }
  });

  test("set_attributes may remove a class", () => {
    const state = withPlainDiv([classProp("plain", "card") as Prop]);
    expect(
      filter(
        [change("props", [remove(["classProp"])])],
        "website_set_attributes",
        {
          state,
        }
      )
    ).toBe("accepted");
  });

  test("an insert never writes a class, even one its own tokens define", () => {
    const newElement = change("instances", [
      add(["n1"], div("n1", [{ type: "text", value: "x" }])),
      add(["section", "children", 0], { type: "id", value: "n1" }),
    ]);
    for (const value of ["hook", "brand", "card active"]) {
      expect(
        filter([
          newElement,
          change("styleSources", [
            add(["t1"], { type: "token", id: "t1", name: "card.active" }),
          ]),
          change("props", [add(["classProp"], classProp("n1", value))]),
        ])
      ).toEqual({ reason: "attribute_not_allowed", detail: "class" });
    }
  });

  test("a duplicate carries its original's class byte for byte, and nothing else", () => {
    const state = withPlainDiv([classProp("heading", "hero big") as Prop]);
    const payload = run(state, "instances.duplicateAfterItself", {
      sourceInstanceId: "heading",
      parentInstanceId: "section",
    });
    expect(
      filter(payload, "website_duplicate_element", {
        state,
        duplicateSourceId: "heading",
      })
    ).toBe("accepted");
    expect(filter(payload, "website_duplicate_element", { state })).toEqual({
      reason: "attribute_not_allowed",
      detail: "class",
    });
    const altered = structuredClone(payload);
    for (const entry of altered) {
      for (const patch of entry.patches) {
        const value = (patch as { value?: { name?: string; value?: string } })
          .value;
        if (value?.name === "class") {
          value.value = "hero big hook";
        }
      }
    }
    expect(
      filter(altered, "website_duplicate_element", {
        state,
        duplicateSourceId: "heading",
      })
    ).toEqual({ reason: "attribute_not_allowed", detail: "class" });
  });
});

describe("token names", () => {
  test("a new token's name follows the grammar", () => {
    for (const name of [
      "{x",
      "a b",
      `a${"b".repeat(64)}`,
      "1card",
      "-x",
      "a<b",
    ]) {
      expect(
        filter([
          change("styleSources", [
            add(["t1"], { type: "token", id: "t1", name }),
          ]),
        ])
      ).toMatchObject({ reason: "style_not_allowed" });
    }
    for (const name of ["card", "card.title", "card__body", "Card-2_x"]) {
      expect(
        filter([
          change("styleSources", [
            add(["t1"], { type: "token", id: "t1", name }),
          ]),
        ])
      ).toBe("accepted");
    }
  });
});

describe("a person's element is not restyled", () => {
  test("an insert does not change an existing element's selection", () => {
    expect(
      filter([
        change("styleSourceSelections", [
          add(["heading"], { instanceId: "heading", values: ["brandToken"] }),
        ]),
      ])
    ).toEqual({
      reason: "change_not_allowed",
      detail: "styleSourceSelections",
    });
    expect(
      filter([
        change("styleSourceSelections", [
          replace(["section", "values"], ["sectionLocal"]),
        ]),
      ])
    ).toEqual({
      reason: "change_not_allowed",
      detail: "styleSourceSelections",
    });
  });

  test("an insert does not change an existing local source's styles", () => {
    expect(
      filter([
        change("styles", [
          add(["sectionLocal:base:color:"], {
            styleSourceId: "sectionLocal",
            breakpointId: "base",
            property: "color",
            value: { type: "keyword", value: "red" },
          }),
        ]),
      ])
    ).toEqual({ reason: "change_not_allowed", detail: "styles" });
    expect(
      filter([change("styles", [remove(["sectionLocal:base:paddingTop:"])])])
    ).toEqual({ reason: "change_not_allowed", detail: "styles" });
  });

  test("set_styles writes the target's own local source only", async () => {
    const { state } = loadAgentFixture();
    // the target's first local source: created, selected and styled
    const first = run(state, "styles.updateDeclarations", {
      updates: [
        {
          instanceId: "heading",
          property: "color",
          value: { type: "keyword", value: "red" },
          createLocalIfMissing: true,
        },
      ],
    });
    expect(
      filter(first, "website_set_styles", { styleTargetId: "heading" })
    ).toBe("accepted");
    expect(
      filter(first, "website_set_styles", { styleTargetId: "section" })
    ).toMatchObject({ reason: "change_not_allowed" });
    expect(filter(first, "website_set_styles")).toMatchObject({
      reason: "change_not_allowed",
    });
    const existing = run(state, "styles.updateDeclarations", {
      updates: [
        {
          instanceId: "section",
          property: "color",
          value: { type: "keyword", value: "red" },
          createLocalIfMissing: true,
        },
      ],
    });
    expect(
      filter(existing, "website_set_styles", { styleTargetId: "section" })
    ).toBe("accepted");
    expect(
      filter(
        run(state, "styles.deleteDeclarations", {
          deletions: [{ instanceId: "section", property: "paddingTop" }],
        }),
        "website_set_styles",
        { styleTargetId: "section" }
      )
    ).toBe("accepted");
  });

  test("set_styles does not attach, detach or reorder tokens", () => {
    expect(
      filter(
        [
          change("styleSourceSelections", [
            add(["heading"], { instanceId: "heading", values: ["brandToken"] }),
          ]),
        ],
        "website_set_styles",
        { styleTargetId: "heading" }
      )
    ).toEqual({
      reason: "change_not_allowed",
      detail: "styleSourceSelections",
    });
    for (const values of [["sectionLocal"], ["sectionLocal", "brandToken"]]) {
      expect(
        filter(
          [
            change("styleSourceSelections", [
              replace(["section", "values"], values),
            ]),
          ],
          "website_set_styles",
          { styleTargetId: "section" }
        )
      ).toEqual({
        reason: "change_not_allowed",
        detail: "styleSourceSelections",
      });
    }
  });
});

describe("the adversarial review", () => {
  const moveHeadingInto = (parentId: string, index = 0) => [
    change("instances", [
      remove(["section", "children", 0]),
      add([parentId, "children", index], { type: "id", value: "heading" }),
    ]),
  ];

  test("2. no element gains a child where none renders or where code or data lives", () => {
    const { state } = loadAgentFixture();
    state.instances!.set("rule", {
      type: "instance",
      id: "rule",
      component: "ws:element",
      tag: "hr",
      children: [],
    });
    const section = state.instances!.get("section")!;
    state.instances!.set("section", {
      ...section,
      children: [...section.children, { type: "id", value: "rule" }],
    });
    const cases: Array<[string, string]> = [
      ["image", "element_not_editable"],
      ["rule", "element_not_editable"],
      ["embed", "element_holds_code"],
      ["signup", "element_holds_data"],
      ["resourceForm", "element_holds_data"],
      ["collection", "element_holds_data"],
      ["boundText", "element_holds_data"],
    ];
    for (const [parentId, reason] of cases) {
      expect(
        filter(moveHeadingInto(parentId), "website_move_element", { state })
      ).toEqual({ reason });
    }
    expect(
      filter(moveHeadingInto("homeBody", 2), "website_move_element", { state })
    ).toBe("accepted");
  });

  const styleOn = (
    instanceId: string,
    property: string,
    value: unknown
  ): BuilderPatchChange[] => [
    change("styleSources", [add(["l1"], { type: "local", id: "l1" })]),
    change("styleSourceSelections", [
      add([instanceId], { instanceId, values: ["l1"] }),
    ]),
    change("styles", [
      add([`l1:base:${property}:`], {
        styleSourceId: "l1",
        breakpointId: "base",
        property,
        value,
      }),
    ]),
  ];

  test("3. set_styles does not style an element that holds data or code, nor a page root's custom properties", () => {
    const none = { type: "keyword", value: "none" };
    const cases: Array<[string, string]> = [
      ["embed", "element_holds_code"],
      ["signup", "element_holds_data"],
      ["resourceForm", "element_holds_data"],
      ["collection", "element_holds_data"],
      ["boundText", "element_holds_data"],
    ];
    for (const [target, reason] of cases) {
      expect(
        filter(styleOn(target, "display", none), "website_set_styles", {
          styleTargetId: target,
        })
      ).toEqual({ reason });
    }
    expect(
      filter(
        styleOn("homeBody", "--brand-color", { type: "keyword", value: "red" }),
        "website_set_styles",
        { styleTargetId: "homeBody" }
      )
    ).toEqual({ reason: "style_not_allowed", detail: "--brand-color" });
    expect(
      filter(
        styleOn("homeBody", "backgroundColor", {
          type: "keyword",
          value: "white",
        }),
        "website_set_styles",
        { styleTargetId: "homeBody" }
      )
    ).toBe("accepted");
  });

  test("5. no second prop of one name on an element", () => {
    const { state } = loadAgentFixture();
    state.props!.set("linkHref", {
      id: "linkHref",
      instanceId: "link",
      name: "href",
      type: "expression",
      value: '"https://example.org"',
    });
    expect(
      filter(
        [
          change("props", [
            add(["zz"], {
              id: "zz",
              instanceId: "link",
              name: "href",
              type: "string",
              value: "/x",
            }),
          ]),
        ],
        "website_set_attributes",
        { state }
      )
    ).toEqual({ reason: "attribute_not_allowed", detail: "href" });
  });

  test("6. styling changes only under the tools that style, and only their own", () => {
    const style = (sourceId: string, property: string) =>
      add([`${sourceId}:base:${property}:`], {
        styleSourceId: sourceId,
        breakpointId: "base",
        property,
        value: { type: "keyword", value: "none" },
      });
    const cases: Array<[AgentWriteTool, BuilderPatchChange[], string]> = [
      [
        "website_move_element",
        [change("styles", [style("sectionLocal", "display")])],
        "styles",
      ],
      [
        "website_delete_element",
        [change("styles", [remove(["sectionLocal:base:paddingTop:"])])],
        "styles",
      ],
      [
        "website_set_text",
        [change("styleSourceSelections", [remove(["section"])])],
        "styleSourceSelections",
      ],
      [
        "website_set_attributes",
        [
          change("styleSourceSelections", [
            add(["heading"], { instanceId: "heading", values: ["brandToken"] }),
          ]),
        ],
        "styleSourceSelections",
      ],
      [
        "website_update_page",
        [
          change("styleSources", [
            add(["t1"], { type: "token", id: "t1", name: "card" }),
          ]),
        ],
        "styleSources",
      ],
      [
        "website_move_element",
        [change("styleSources", [remove(["sectionLocal"])])],
        "styleSources",
      ],
    ];
    for (const [tool, payload, detail] of cases) {
      expect(filter(payload, tool)).toEqual({
        reason: "change_not_allowed",
        detail,
      });
    }
  });

  test("6. an insert adds props to its own new elements only", () => {
    for (const name of ["title", "class"]) {
      expect(
        filter([
          change("props", [
            add(["p1"], {
              id: "p1",
              instanceId: "heading",
              name,
              type: "string",
              value: "x",
            }),
          ]),
        ])
      ).toEqual({ reason: "element_not_editable" });
    }
  });

  test("6. the real duplicate and delete of a styled element pass", () => {
    const { state } = loadAgentFixture();
    state.styleSources!.set("headingLocal", {
      type: "local",
      id: "headingLocal",
    });
    state.styleSourceSelections!.set("heading", {
      instanceId: "heading",
      values: ["brandToken", "headingLocal"],
    });
    state.styles!.set("headingLocal:base:color:", {
      styleSourceId: "headingLocal",
      breakpointId: "base",
      property: "color",
      value: { type: "keyword", value: "red" },
    });
    expect(
      filter(
        run(state, "instances.duplicateAfterItself", {
          sourceInstanceId: "heading",
          parentInstanceId: "section",
        }),
        "website_duplicate_element",
        { state, duplicateSourceId: "heading" }
      )
    ).toBe("accepted");
    expect(
      filter(
        run(state, "instances.delete", { instanceIds: ["heading"] }),
        "website_delete_element",
        { state }
      )
    ).toBe("accepted");
  });

  test("7. everything added hangs off a page, nothing loops, and moved data stays", () => {
    // a new div adopting bound text
    expect(
      filter(
        [
          change("instances", [
            add(["n1"], div("n1", [{ type: "id", value: "boundText" }])),
            replace(["section", "children", 5], { type: "id", value: "n1" }),
          ]),
        ],
        "website_move_element"
      )
    ).toEqual({ reason: "element_holds_data" });
    // an orphan
    expect(filter([change("instances", [add(["n1"], div("n1"))])])).toEqual({
      reason: "change_not_allowed",
      detail: "instances",
    });
    // a two-node cycle
    expect(
      filter([
        change("instances", [
          add(["n1"], div("n1", [{ type: "id", value: "n2" }])),
          add(["n2"], div("n2", [{ type: "id", value: "n1" }])),
          add(["section", "children", 0], { type: "id", value: "n1" }),
        ]),
      ])
    ).toEqual({ reason: "change_not_allowed", detail: "instances" });
    // a self-reference
    expect(
      filter([
        change("instances", [
          add(["n1"], div("n1", [{ type: "id", value: "n1" }])),
          add(["section", "children", 0], { type: "id", value: "n1" }),
        ]),
      ])
    ).toEqual({ reason: "change_not_allowed", detail: "instances" });
  });

  test("8. a restore cannot carry an extra key", () => {
    const { state } = loadAgentFixture();
    const restoreFrom: AgentSnapshotContent = {
      pages: serializePages(state.pages!),
      instances: serializeData(state.instances!),
      props: serializeData(state.props!),
      styles: serializeStyles(state.styles!),
      styleSources: serializeData(state.styleSources!),
      styleSourceSelections: serializeStyleSourceSelections(
        state.styleSourceSelections!
      ),
    };
    const pages = structuredClone(state.pages!) as unknown as Record<
      string,
      unknown
    > & { pages: Map<string, Record<string, unknown>> };
    pages.evil = "<script>";
    pages.pages.set("about", {
      ...pages.pages.get("about")!,
      evil: "<script>",
    });
    const payload = AGENT_WRITABLE_NAMESPACES.map((namespace) =>
      change(namespace, [
        replace(
          [],
          namespace === "pages" ? pages : structuredClone(state[namespace])
        ),
      ])
    );
    expect(
      filter(payload, "website_restore_snapshot", { restoreFrom })
    ).toEqual({ reason: "change_not_allowed", detail: "restore" });
  });

  test("9. an id is unique, and a duplicate does not copy one", () => {
    const idProp = (id: string, instanceId: string, value: string) => ({
      id,
      instanceId,
      name: "id",
      type: "string",
      value,
    });
    const state = withPlainDiv([idProp("paraId", "para", "intro") as Prop]);
    expect(
      filter(
        [change("props", [add(["hid"], idProp("hid", "heading", "intro"))])],
        "website_set_attributes",
        { state }
      )
    ).toEqual({ reason: "attribute_value_not_allowed", detail: "id" });
    expect(
      filter(
        [change("props", [add(["hid"], idProp("hid", "heading", "lead"))])],
        "website_set_attributes",
        { state }
      )
    ).toBe("accepted");
    // the runtime copies the id; a filter cannot drop it, so it refuses
    expect(
      filter(
        run(state, "instances.duplicateAfterItself", {
          sourceInstanceId: "para",
          parentInstanceId: "section",
        }),
        "website_duplicate_element",
        { state, duplicateSourceId: "para" }
      )
    ).toEqual({ reason: "attribute_value_not_allowed", detail: "id" });
  });

  test("10. rel holds known tokens, and a new tab needs noopener", () => {
    const prop = (id: string, name: string, value: string) =>
      add([id], { id, instanceId: "link", name, type: "string", value });
    expect(
      filter(
        [change("props", [prop("r", "rel", "evil")])],
        "website_set_attributes"
      )
    ).toEqual({ reason: "attribute_value_not_allowed", detail: "rel" });
    expect(
      filter(
        [change("props", [prop("t", "target", "_blank")])],
        "website_set_attributes"
      )
    ).toEqual({ reason: "attribute_value_not_allowed", detail: "rel" });
    expect(
      filter(
        [
          change("props", [
            prop("t", "target", "_blank"),
            prop("r", "rel", "noopener noreferrer"),
          ]),
        ],
        "website_set_attributes"
      )
    ).toBe("accepted");
  });

  test("11. a delete of 6,000 elements with 24,000 props is judged in well under a second", () => {
    const { state } = loadAgentFixture();
    const instances = new Map(state.instances);
    const props = new Map(state.props);
    const children: Instance["children"] = [];
    for (let index = 0; index < 6000; index += 1) {
      const id = `big${index}`;
      children.push({ type: "id", value: id });
      instances.set(id, div(id, [{ type: "text", value: "x" }]));
      for (const name of ["title", "lang", "role", "dir"]) {
        props.set(`${id}:${name}`, {
          id: `${id}:${name}`,
          instanceId: id,
          name,
          type: "string",
          value: "x",
        });
      }
    }
    instances.set("big", div("big", children));
    const section = instances.get("section")!;
    instances.set("section", {
      ...section,
      children: [...section.children, { type: "id", value: "big" }],
    });
    const big = { ...state, instances, props };
    const payload = [
      change("instances", [
        remove(["section", "children", section.children.length]),
        remove(["big"]),
        ...children.map((child) => remove([child.value as string])),
      ]),
      change(
        "props",
        [...props.keys()]
          .filter((key) => key.startsWith("big"))
          .map((key) => remove([key]))
      ),
    ];
    const started = performance.now();
    expect(filter(payload, "website_delete_element", { state: big })).toBe(
      "accepted"
    );
    expect(performance.now() - started).toBeLessThan(500);
  });
});

describe("token reuse through the payload filter (plan 2026-12-09, A1-4, R-A4, D2, D3)", () => {
  /**
   * The fixture plus test-local tokens (the shared fixture JSON is not
   * changed, so the outcome table does not move): urlToken loads an image
   * from another host, assetToken one of the site's images, varToken a
   * person's variable, rootVars custom properties, and a second brand.
   */
  const withTokens = () => {
    const { state } = loadAgentFixture();
    const token = (id: string, name: string) =>
      state.styleSources!.set(id, { type: "token", id, name });
    const style = (styleSourceId: string, property: string, value: unknown) =>
      state.styles!.set(`${styleSourceId}:base:${property}:`, {
        styleSourceId,
        breakpointId: "base",
        property: property as never,
        value: value as never,
      });
    token("urlToken", "remote");
    style("urlToken", "backgroundImage", {
      type: "layers",
      value: [
        {
          type: "image",
          value: { type: "url", url: "https://x.example/a.png" },
        },
      ],
    });
    token("assetToken", "hero");
    style("assetToken", "backgroundImage", {
      type: "layers",
      value: [{ type: "image", value: { type: "asset", value: "img1" } }],
    });
    token("varToken", "themed");
    style("varToken", "backgroundImage", { type: "var", value: "bg" });
    token("rootVars", "vars");
    style("rootVars", "--brand-color", { type: "keyword", value: "navy" });
    token("brandToken2", "brand");
    state.styleSources!.set("headingLocal", {
      type: "local",
      id: "headingLocal",
    });
    state.styleSourceSelections!.set("heading", {
      instanceId: "heading",
      values: ["headingLocal"],
    });
    return state;
  };
  const attachOption = (
    tokenId: string,
    targetIds: string[],
    extra: Partial<AgentAttachOption> = {}
  ): AgentAttachOption => ({
    tokenId,
    targetIds: new Set(targetIds),
    detach: false,
    ...extra,
  });
  const attachAs = (
    state: BuilderState,
    payload: BuilderPatchChange[],
    attach: AgentAttachOption | undefined
  ) => filter(payload, "website_attach_token", { state, attach });
  const attachRun = (
    state: BuilderState,
    tokenId: string,
    instanceIds: string[]
  ) =>
    run(state, "designTokens.attach", {
      designTokenId: tokenId,
      instanceIds,
      position: "before-local",
    });
  const selections = (patches: BuilderPatchChange["patches"]) => [
    change("styleSourceSelections", patches),
  ];
  const refusedSelections = {
    reason: "change_not_allowed",
    detail: "styleSourceSelections",
  };

  describe("insert", () => {
    test('the real insert of <p class="brand"> adds no styleSources or styles record for the token and is accepted', () => {
      const fixture = loadAgentFixture();
      const prepared = prepareAgentFragment('<p class="brand">x</p>', {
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
        throw new Error(JSON.stringify(prepared.refusal));
      }
      const payload = run(fixture.state, "instances.insertFragment", {
        parentInstanceId: "section",
        fragment: prepared.value.fragment,
        mode: "append",
      });
      const namespaces = payload
        .filter((item) => item.patches.length > 0)
        .map((item) => item.namespace);
      expect(namespaces).not.toContain("styleSources");
      expect(namespaces).not.toContain("styles");
      const added = payload.find(
        (item) => item.namespace === "styleSourceSelections"
      )!.patches[0] as { value: { values: string[] } };
      expect(added.value.values).toEqual(["brandToken"]);
      expect(filter(payload, "website_insert_html")).toBe("accepted");
    });

    const insertSelecting = (tokenId: string) => [
      change("instances", [
        add(["n1"], div("n1", [{ type: "text", value: "x" }])),
        add(["section", "children", 0], { type: "id", value: "n1" }),
      ]),
      change("styleSourceSelections", [
        add(["n1"], { instanceId: "n1", values: [tokenId] }),
      ]),
    ];

    test("a hand-built insert selecting urlToken on a created element is refused token_not_allowed", () => {
      expect(
        filter(insertSelecting("urlToken"), "website_insert_html", {
          state: withTokens(),
        })
      ).toEqual({ reason: "token_not_allowed", detail: "urlToken" });
    });

    test("a hand-built insert selecting assetToken follows AGENT_ATTACH_ASSET_IMAGES", () => {
      const accepted =
        filter(insertSelecting("assetToken"), "website_insert_html", {
          state: withTokens(),
        }) === "accepted";
      expect(accepted).toBe(AGENT_ATTACH_ASSET_IMAGES);
    });

    test("selecting brandToken on an existing element stays change_not_allowed", () => {
      expect(
        filter(
          selections([
            add(["heading"], { instanceId: "heading", values: ["brandToken"] }),
          ]),
          "website_insert_html"
        )
      ).toEqual(refusedSelections);
    });
  });

  describe("attach, accepted", () => {
    test("adds brandToken to heading before its local source", () => {
      const state = withTokens();
      const payload = attachRun(state, "brandToken", ["heading"]);
      expect(
        attachAs(state, payload, attachOption("brandToken", ["heading"]))
      ).toBe("accepted");
      const after = filterAgentPayload({
        tool: "website_attach_token",
        before: state,
        payload,
        imageAssetIds: new Set(["img1"]),
        attach: attachOption("brandToken", ["heading"]),
      });
      expect(
        after.ok && after.after.styleSourceSelections!.get("heading")
      ).toEqual({
        instanceId: "heading",
        values: ["brandToken", "headingLocal"],
      });
    });

    test("creates a selection for an element with none", () => {
      const { state } = loadAgentFixture();
      const payload = attachRun(state, "brandToken", ["para"]);
      expect(
        attachAs(state, payload, attachOption("brandToken", ["para"]))
      ).toBe("accepted");
    });

    test("detaches brandToken from a qualifying section, leaving [sectionLocal]", () => {
      const { state } = loadAgentFixture();
      const payload = run(state, "designTokens.detach", {
        designTokenId: "brandToken",
        instanceIds: ["section"],
      });
      expect(
        attachAs(
          state,
          payload,
          attachOption("brandToken", ["section"], {
            detach: true,
            detachable: new Map([["section", "any"]]),
          })
        )
      ).toBe("accepted");
      expect(
        attachAs(
          state,
          payload,
          attachOption("brandToken", ["section"], {
            detach: true,
            detachable: new Map([["section", new Set(["brandToken"])]]),
          })
        )
      ).toBe("accepted");
    });

    test("attaches assetToken as AGENT_ATTACH_ASSET_IMAGES says, and varToken", () => {
      const state = withTokens();
      const accepted =
        attachAs(
          state,
          attachRun(state, "assetToken", ["heading"]),
          attachOption("assetToken", ["heading"])
        ) === "accepted";
      expect(accepted).toBe(AGENT_ATTACH_ASSET_IMAGES);
      expect(
        attachAs(
          state,
          attachRun(state, "varToken", ["heading"]),
          attachOption("varToken", ["heading"])
        )
      ).toBe("accepted");
    });
  });

  describe("attach, refused", () => {
    const heading = (values: string[]) =>
      selections([replace(["heading", "values"], values)]);

    test("without its option", () => {
      const state = withTokens();
      expect(
        attachAs(state, attachRun(state, "brandToken", ["heading"]), undefined)
      ).toEqual(refusedSelections);
    });

    test("another value moved", () => {
      const state = withTokens();
      state.styleSourceSelections!.set("heading", {
        instanceId: "heading",
        values: ["varToken", "headingLocal"],
      });
      expect(
        attachAs(
          state,
          heading(["headingLocal", "brandToken", "varToken"]),
          attachOption("brandToken", ["heading"])
        )
      ).toEqual(refusedSelections);
    });

    test("the token added twice", () => {
      expect(
        attachAs(
          withTokens(),
          heading(["brandToken", "brandToken", "headingLocal"]),
          attachOption("brandToken", ["heading"])
        )
      ).toEqual(refusedSelections);
    });

    test("a second token added", () => {
      expect(
        attachAs(
          withTokens(),
          heading(["brandToken", "varToken", "headingLocal"]),
          attachOption("brandToken", ["heading"])
        )
      ).toEqual(refusedSelections);
    });

    test("a local source added", () => {
      expect(
        attachAs(
          withTokens(),
          [
            change("styleSources", [add(["l9"], { type: "local", id: "l9" })]),
            ...heading(["brandToken", "headingLocal", "l9"]),
          ],
          attachOption("brandToken", ["heading"])
        )
      ).toEqual({ reason: "change_not_allowed", detail: "styleSources" });
      expect(
        attachAs(
          withTokens(),
          heading(["brandToken", "headingLocal", "sectionLocal"]),
          attachOption("brandToken", ["heading"])
        )
      ).toEqual(refusedSelections);
    });

    test("an element not named", () => {
      const state = withTokens();
      expect(
        attachAs(
          state,
          attachRun(state, "brandToken", ["heading", "para"]),
          attachOption("brandToken", ["heading"])
        )
      ).toEqual(refusedSelections);
    });

    test("a selection record deleted", () => {
      expect(
        attachAs(
          withTokens(),
          selections([remove(["heading"])]),
          attachOption("brandToken", ["heading"], {
            detach: true,
            detachable: new Map([["heading", "any"]]),
          })
        )
      ).toEqual(refusedSelections);
    });

    test("a styles, styleSources (even renaming the token), props, instances or pages change", () => {
      const state = withTokens();
      const attach = attachOption("brandToken", ["heading"]);
      const real = attachRun(state, "brandToken", ["heading"]);
      const cases: Array<[BuilderPatchChange, string]> = [
        [
          change("styles", [
            add(["brandToken:base:color:"], {
              styleSourceId: "brandToken",
              breakpointId: "base",
              property: "color",
              value: { type: "keyword", value: "red" },
            }),
          ]),
          "styles",
        ],
        [
          change("styleSources", [replace(["brandToken", "name"], "brand3")]),
          "styleSources",
        ],
        [
          change("props", [
            add(["p9"], {
              id: "p9",
              instanceId: "heading",
              name: "title",
              type: "string",
              value: "x",
            }),
          ]),
          "props",
        ],
        [
          change("instances", [
            replace(["heading", "children"], [{ type: "text", value: "y" }]),
          ]),
          "instances",
        ],
        [
          change("pages", [replace(["pages", "home", "name"], "Home 2")]),
          "pages",
        ],
      ];
      for (const [extra, namespace] of cases) {
        expect(attachAs(state, [...real, extra], attach), namespace).toEqual({
          reason: "change_not_allowed",
          detail: namespace,
        });
      }
    });

    test(":root's selection", () => {
      expect(
        attachAs(
          withTokens(),
          selections([
            add([":root"], { instanceId: ":root", values: ["brandToken"] }),
          ]),
          attachOption("brandToken", [":root"])
        )
      ).toEqual({ reason: "root_style_not_allowed" });
    });

    test("a page root's selection, with rootVars (R-A4: a token of custom properties never reaches a page's root)", () => {
      const state = withTokens();
      expect(
        attachAs(
          state,
          attachRun(state, "rootVars", ["homeBody"]),
          attachOption("rootVars", ["homeBody"])
        )
      ).toEqual({ reason: "root_style_not_allowed" });
    });

    test("a target holding data, and one holding code", () => {
      const state = withTokens();
      expect(
        attachAs(
          state,
          attachRun(state, "brandToken", ["signup"]),
          attachOption("brandToken", ["signup"])
        )
      ).toEqual({ reason: "element_holds_data" });
      expect(
        attachAs(
          state,
          attachRun(state, "brandToken", ["embed"]),
          attachOption("brandToken", ["embed"])
        )
      ).toEqual({ reason: "element_holds_code" });
    });

    test("urlToken is refused token_not_allowed with its id", () => {
      const state = withTokens();
      expect(
        attachAs(
          state,
          attachRun(state, "urlToken", ["heading"]),
          attachOption("urlToken", ["heading"])
        )
      ).toEqual({ reason: "token_not_allowed", detail: "urlToken" });
    });

    test("a detach that also reorders", () => {
      const state = withTokens();
      state.styleSourceSelections!.set("heading", {
        instanceId: "heading",
        values: ["varToken", "brandToken", "headingLocal"],
      });
      expect(
        attachAs(
          state,
          heading(["headingLocal", "varToken"]),
          attachOption("brandToken", ["heading"], {
            detach: true,
            detachable: new Map([["heading", "any"]]),
          })
        )
      ).toEqual(refusedSelections);
    });

    test("a detach that leaves the token once (an element wearing it twice)", () => {
      const state = withTokens();
      state.styleSourceSelections!.set("heading", {
        instanceId: "heading",
        values: ["brandToken", "brandToken", "headingLocal"],
      });
      const payload = run(state, "designTokens.detach", {
        designTokenId: "brandToken",
        instanceIds: ["heading"],
      });
      expect(
        attachAs(
          state,
          payload,
          attachOption("brandToken", ["heading"], {
            detach: true,
            detachable: new Map([["heading", "any"]]),
          })
        )
      ).toEqual(refusedSelections);
    });
  });

  describe("detach, narrowed (D2, D3)", () => {
    const detachSection = () => {
      const { state } = loadAgentFixture();
      return {
        state,
        payload: run(state, "designTokens.detach", {
          designTokenId: "brandToken",
          instanceIds: ["section"],
        }),
      };
    };

    test("a detach with the detachable field absent refuses everything", () => {
      const { state, payload } = detachSection();
      expect(
        attachAs(
          state,
          payload,
          attachOption("brandToken", ["section"], { detach: true })
        )
      ).toEqual({ reason: "token_not_detachable", detail: "section" });
    });

    test("an element missing from detachable is refused with its id", () => {
      const { state, payload } = detachSection();
      expect(
        attachAs(
          state,
          payload,
          attachOption("brandToken", ["section"], {
            detach: true,
            detachable: new Map([["heading", "any"]]),
          })
        )
      ).toEqual({ reason: "token_not_detachable", detail: "section" });
    });

    test("an element that qualifies only for another token is refused", () => {
      const { state, payload } = detachSection();
      expect(
        attachAs(
          state,
          payload,
          attachOption("brandToken", ["section"], {
            detach: true,
            detachable: new Map([["section", new Set(["otherToken"])]]),
          })
        )
      ).toEqual({ reason: "token_not_detachable", detail: "section" });
    });

    test("an attach on a snapshot element needs no detachable entry", () => {
      const state = withTokens();
      expect(
        attachAs(
          state,
          attachRun(state, "brandToken", ["heading"]),
          attachOption("brandToken", ["heading"], { detachable: new Map() })
        )
      ).toBe("accepted");
    });

    test("delete, duplicate and insert are unchanged by the rule", () => {
      const { state } = loadAgentFixture();
      state.styleSourceSelections!.set("heading", {
        instanceId: "heading",
        values: ["brandToken"],
      });
      expect(
        filter(
          run(state, "instances.delete", { instanceIds: ["heading"] }),
          "website_delete_element",
          {
            state,
          }
        )
      ).toBe("accepted");
      expect(
        filter(
          run(state, "instances.duplicateAfterItself", {
            sourceInstanceId: "heading",
            parentInstanceId: "section",
          }),
          "website_duplicate_element",
          { state, duplicateSourceId: "heading" }
        )
      ).toBe("accepted");
    });

    test("set_styles creating a local source on an existing element is unchanged", () => {
      const { state } = loadAgentFixture();
      expect(
        filter(
          run(state, "styles.updateDeclarations", {
            updates: [
              {
                instanceId: "heading",
                property: "color",
                value: { type: "keyword", value: "red" },
                createLocalIfMissing: true,
              },
            ],
          }),
          "website_set_styles",
          { state, styleTargetId: "heading" }
        )
      ).toBe("accepted");
    });
  });

  describe("unchanged rules", () => {
    test("a duplicate of an element wearing urlToken is still accepted (Settled 7)", () => {
      const state = withTokens();
      state.styleSourceSelections!.set("heading", {
        instanceId: "heading",
        values: ["urlToken", "headingLocal"],
      });
      expect(
        filter(
          run(state, "instances.duplicateAfterItself", {
            sourceInstanceId: "heading",
            parentInstanceId: "section",
          }),
          "website_duplicate_element",
          { state, duplicateSourceId: "heading" }
        )
      ).toBe("accepted");
    });
  });
});
