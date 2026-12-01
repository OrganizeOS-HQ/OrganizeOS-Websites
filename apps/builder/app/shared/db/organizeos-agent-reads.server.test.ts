import { describe, expect, test } from "vitest";
import type { Instance, Prop } from "@webstudio-is/sdk";
import {
  createMemoryDb,
  fixtureAssets,
  fixtureBuildRow,
  memoryOrganizationId,
  memoryProjectId,
  otherProjectId,
} from "./__fixtures__/organizeos-agent-memory-db";
import {
  loadAgentBuild,
  type AgentBuild,
} from "./organizeos-agent-build.server";
import {
  defaultExecutor,
  readDesign,
  readElement,
  readStructure,
  type AgentRuntimeExecutor,
} from "./organizeos-agent-reads.server";

const load = async (
  change?: (row: ReturnType<typeof fixtureBuildRow>) => void
): Promise<AgentBuild> => {
  const db = createMemoryDb();
  const row = fixtureBuildRow({
    projectId: memoryProjectId,
    buildId: "build-memory",
  });
  change?.(row);
  db.addProject(row);
  db.addProject(
    fixtureBuildRow({
      projectId: otherProjectId,
      buildId: "build-other",
      idPrefix: "other-",
    })
  );
  const loaded = await loadAgentBuild(
    db.ctx,
    memoryOrganizationId,
    async (id) => fixtureAssets(id)
  );
  if (loaded.ok === false) {
    throw new Error("fixture did not load");
  }
  return loaded.value;
};

const spying = (agent: AgentBuild) => {
  const calls: Array<{ id: string; input: unknown }> = [];
  const run = defaultExecutor(agent);
  const execute: AgentRuntimeExecutor = (args) => {
    calls.push({ id: args.id, input: args.input });
    return run(args);
  };
  return { execute, calls };
};

describe("website_read_structure", () => {
  test("maps instances.list from the page's root and adds a text preview capped at 80", async () => {
    const agent = await load((row) => {
      const instances = JSON.parse(row.instances) as Instance[];
      instances.find((instance) => instance.id === "heading")!.children = [
        { type: "text", value: "W".repeat(120) },
      ];
      row.instances = JSON.stringify(instances);
    });
    const { execute, calls } = spying(agent);
    const answer = await readStructure(agent, { pageId: "home" }, execute);
    expect(calls).toEqual([
      {
        id: "instances.list",
        input: { rootInstanceId: "homeBody", maxDepth: 3, limit: 100 },
      },
    ]);
    expect(answer.ok).toBe(true);
    const result = (answer as Extract<typeof answer, { ok: true }>).result;
    expect(result.page).toEqual({ id: "home", name: "Home", path: "" });
    expect(result.rootId).toBe("homeBody");
    expect(result.elements[0]).toMatchObject({
      id: "homeBody",
      component: "ws:element",
      tag: "body",
      label: null,
      depth: 0,
      parentId: null,
      index: null,
    });
    const heading = result.elements.find((element) => element.id === "heading");
    expect(heading).toEqual({
      id: "heading",
      component: "ws:element",
      tag: "h2",
      label: null,
      text: "W".repeat(80),
      childCount: 1,
      depth: 2,
      parentId: "section",
      index: 0,
    });
    // bound text is data, never returned
    const bound = result.elements.find((element) => element.id === "boundText");
    expect(bound?.text).toBe("");
    expect(JSON.stringify(result)).not.toContain("$ws$dataSource");
    expect(result.total).toBe(result.elements.length);
    expect(result.nextCursor).toBeNull();
  });

  test("pages with the runtime's cursor", async () => {
    const agent = await load();
    const first = await readStructure(agent, { pageId: "home", limit: 3 });
    expect(
      first.ok && first.result.elements.map((element) => element.id)
    ).toEqual(["homeBody", "section", "heading"]);
    const cursor = first.ok ? first.result.nextCursor : null;
    expect(cursor).toBe("3");
    const second = await readStructure(agent, {
      pageId: "home",
      limit: 3,
      cursor: cursor!,
    });
    expect(second.ok && second.result.elements[0].id).toBe("para");
  });

  test("a root inside the page, and a depth", async () => {
    const agent = await load();
    const answer = await readStructure(agent, {
      pageId: "home",
      rootId: "para",
      maxDepth: 0,
    });
    expect(
      answer.ok && answer.result.elements.map((element) => element.id)
    ).toEqual(["para"]);
  });

  test("answers not_found for a page or root of another project, and for a root on another page", async () => {
    const agent = await load();
    for (const args of [
      { pageId: "other-home" },
      { pageId: "home", rootId: "other-homeBody" },
      { pageId: "about", rootId: "heading" },
      { pageId: "home", rootId: "missing" },
    ]) {
      expect(await readStructure(agent, args)).toEqual({
        ok: false,
        code: "not_found",
      });
    }
  });
});

describe("website_read_structure previews (review finding 10)", () => {
  test("a preview is the element's own direct text, and empty for code or a non-insertable element", async () => {
    const agent = await load((row) => {
      const instances = JSON.parse(row.instances) as Instance[];
      const body = instances.find((instance) => instance.id === "homeBody")!;
      body.children.push(
        { type: "id", value: "legacyScript" },
        { type: "id", value: "headTitle" }
      );
      instances.push(
        {
          type: "instance",
          id: "legacyScript",
          component: "ws:element",
          tag: "script",
          children: [{ type: "text", value: "steal(document.cookie)" }],
        },
        {
          type: "instance",
          id: "headTitle",
          component: "HeadTitle",
          children: [{ type: "text", value: "Secret title" }],
        }
      );
      row.instances = JSON.stringify(instances);
    });
    const answer = await readStructure(agent, { pageId: "home", maxDepth: 5 });
    const text = new Map(
      answer.ok
        ? answer.result.elements.map((element) => [element.id, element.text])
        : []
    );
    expect(text.get("legacyScript")).toBe("");
    expect(text.get("headTitle")).toBe("");
    expect(text.get("para")).toBe("Hello");
    expect(text.get("strong")).toBe("world");
    expect(text.get("section")).toBe("");
    expect(text.get("box")).toBe("");
    expect(JSON.stringify(answer)).not.toContain("steal(");
    expect(JSON.stringify(answer)).not.toContain("Secret title");
  });
});

describe("a read the runtime refuses (review finding 4)", () => {
  test.each([
    ["a runtime refusal", new Error("boom")],
    [
      "a malformed input",
      Object.assign(new Error("bad"), { code: "BAD_REQUEST" }),
    ],
  ])(
    "%s answers invalid_input operation_refused, never a 500",
    async (_name, error) => {
      const agent = await load();
      const execute: AgentRuntimeExecutor = () => {
        throw error;
      };
      for (const answer of [
        await readStructure(agent, { pageId: "home", cursor: "5" }, execute),
        await readElement(
          agent,
          { pageId: "home", elementId: "heading" },
          execute
        ),
        await readDesign(agent, execute),
      ]) {
        expect(answer).toEqual({
          ok: false,
          code: "invalid_input",
          reason: "operation_refused",
        });
      }
    }
  );

  test("a cursor past the end reads nothing", async () => {
    const agent = await load();
    const answer = await readStructure(agent, {
      pageId: "home",
      cursor: "9999999",
    });
    expect(answer.ok && answer.result.elements).toEqual([]);
  });
});

describe("website_read_element", () => {
  test("returns props and styles, never bindings or embed code", async () => {
    const agent = await load((row) => {
      const props = JSON.parse(row.props) as Prop[];
      props.push(
        {
          id: "boundTitle",
          instanceId: "boundText",
          name: "title",
          type: "expression",
          value: "$ws$dataSource$pageVar",
        },
        {
          id: "linkClick",
          instanceId: "link",
          name: "onclick",
          type: "string",
          value: "steal()",
        },
        {
          id: "linkRaw",
          instanceId: "link",
          name: "dangerouslySetInnerHTML",
          type: "string",
          value: "<b>raw</b>",
        },
        {
          id: "linkSrcdoc",
          instanceId: "link",
          name: "srcdoc",
          type: "string",
          value: "<b>doc</b>",
        }
      );
      row.props = JSON.stringify(props);
    });
    const { execute, calls } = spying(agent);
    const link = await readElement(
      agent,
      { pageId: "home", elementId: "link" },
      execute
    );
    expect(calls).toEqual([
      {
        id: "instances.inspect",
        input: { instanceId: "link", include: ["props", "styles"] },
      },
    ]);
    expect(link).toEqual({
      ok: true,
      result: {
        element: {
          id: "link",
          component: "ws:element",
          tag: "a",
          label: null,
          childCount: 1,
          parentId: "section",
        },
        attributes: [
          { name: "href", type: "string", value: "https://example.org/donate" },
          { name: "onclick", type: "string" },
          { name: "dangerouslySetInnerHTML", type: "string" },
          { name: "srcdoc", type: "string" },
        ],
        styles: [],
        tokens: [],
      },
    });

    const bound = await readElement(agent, {
      pageId: "home",
      elementId: "boundText",
    });
    expect(bound.ok && bound.result.attributes).toEqual([
      { name: "title", type: "expression" },
    ]);

    const embed = await readElement(agent, {
      pageId: "home",
      elementId: "embed",
    });
    expect(embed.ok && embed.result.attributes).toEqual([
      { name: "code", type: "string" },
    ]);
    expect(JSON.stringify(embed)).not.toContain("person-made embed");

    const form = await readElement(agent, {
      pageId: "home",
      elementId: "resourceForm",
    });
    expect(form.ok && form.result.attributes).toEqual([
      { name: "action", type: "resource" },
    ]);

    const collection = await readElement(agent, {
      pageId: "home",
      elementId: "collection",
    });
    expect(collection.ok && collection.result.attributes).toEqual([
      { name: "data", type: "json" },
      { name: "item", type: "parameter" },
    ]);

    const image = await readElement(agent, {
      pageId: "home",
      elementId: "image",
    });
    expect(image.ok && image.result.attributes).toEqual([
      { name: "src", type: "asset", value: "asset:img1" },
      { name: "alt", type: "string", value: "Logo" },
    ]);
  });

  test("returns the element's local styles as CSS text and its tokens", async () => {
    const agent = await load();
    const section = await readElement(agent, {
      pageId: "home",
      elementId: "section",
    });
    expect(section.ok && section.result.styles).toEqual([
      {
        breakpointId: "base",
        state: null,
        property: "paddingTop",
        value: "32px",
      },
    ]);
    expect(section.ok && section.result.tokens).toEqual([
      { id: "brandToken", name: "brand" },
    ]);
  });

  test("an element of another page or project answers not_found", async () => {
    const agent = await load();
    for (const args of [
      { pageId: "about", elementId: "heading" },
      { pageId: "home", elementId: "other-heading" },
      { pageId: "other-home", elementId: "other-heading" },
    ]) {
      expect(await readElement(agent, args)).toEqual({
        ok: false,
        code: "not_found",
      });
    }
  });
});

describe("website_read_design", () => {
  test("lists breakpoints, tokens with CSS text, variables and font families", async () => {
    const agent = await load();
    const { execute, calls } = spying(agent);
    const answer = await readDesign(agent, execute);
    expect(calls).toEqual([
      { id: "breakpoints.list", input: { limit: 50 } },
      { id: "designTokens.list", input: { limit: 200, withUsage: false } },
      { id: "cssVariables.list", input: { limit: 200 } },
      { id: "fonts.list", input: { limit: 100 } },
    ]);
    expect(answer.ok).toBe(true);
    const result = (answer as Extract<typeof answer, { ok: true }>).result;
    expect(result.breakpoints).toEqual([
      {
        id: "base",
        label: "",
        minWidth: null,
        maxWidth: null,
        condition: null,
      },
      {
        id: "bp991",
        label: "Tablet",
        minWidth: null,
        maxWidth: 991,
        condition: null,
      },
      {
        id: "bp767",
        label: "Mobile landscape",
        minWidth: null,
        maxWidth: 767,
        condition: null,
      },
      {
        id: "bp479",
        label: "Mobile portrait",
        minWidth: null,
        maxWidth: 479,
        condition: null,
      },
    ]);
    expect(result.tokens).toEqual([
      {
        id: "brandToken",
        name: "brand",
        styles: [
          {
            breakpointId: "base",
            state: null,
            property: "color",
            value: "navy",
          },
          {
            breakpointId: "base",
            state: null,
            property: "fontWeight",
            value: "600",
          },
        ],
      },
    ]);
    expect(result.tokensTruncated).toBe(false);
    expect(result.cssVariables).toEqual([]);
    expect(result.fonts.uploaded).toEqual(["Inter"]);
    expect(result.fonts.system.length).toBeGreaterThan(0);
  });

  test("never returns a Resource or a data source", async () => {
    const agent = await load();
    const text = JSON.stringify([
      await readDesign(agent),
      await readStructure(agent, { pageId: "home", maxDepth: 10 }),
      ...(await Promise.all(
        [...(agent.state.instances?.keys() ?? [])].map((elementId) =>
          readElement(agent, { pageId: "home", elementId })
        )
      )),
    ]);
    for (const secret of [
      "app.organizeos.org/api",
      "example.org/form",
      "7a2b3c4d-5e6f-5a1b-8c2d-3e4f5a6b7c8d",
      "6f1c3a2e-0b4d-5c8e-9a1f-2b3c4d5e6f70",
      "formResource",
      "Hello from a variable",
      "$ws$dataSource",
      "person-made embed",
      "pageVar",
    ]) {
      expect(text).not.toContain(secret);
    }
  });
});
