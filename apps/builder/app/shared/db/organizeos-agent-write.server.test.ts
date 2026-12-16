// The agent's write engine, end to end on an in-memory build: the real
// loader, input builders, runtime operations, payload filter, save check
// (checkBuildTransactions) and commit (commitBuildTransactions and upstream's
// patch core), with the snapshot functions mirrored from OrganizeOS's
// migration (__fixtures__/organizeos-agent-memory-db.ts). Spec 7 and 13.8;
// plan tasks 10 and 11 with amendments B3 to B8 and B12.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import {
  AGENT_BUSY_WINDOW_MS,
  AGENT_REFUSAL_REASONS,
} from "./organizeos-agent-rules.server";
import { AGENT_DETAIL_PATTERN } from "./organizeos-agent-contract.server";

// Every call of the payload filter, with what it was given and answered, so a
// test can compare what was committed with what the filter accepted.
const { filterCalls } = vi.hoisted(() => ({
  filterCalls: [] as Array<{
    payload: unknown;
    ok: boolean;
  }>,
}));
vi.mock("./organizeos-agent-payload.server", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("./organizeos-agent-payload.server")>();
  return {
    ...actual,
    filterAgentPayload: (
      args: Parameters<typeof actual.filterAgentPayload>[0]
    ) => {
      const answer = actual.filterAgentPayload(args);
      filterCalls.push({
        payload: structuredClone(args.payload),
        ok: answer.ok,
      });
      return answer;
    },
  };
});
import {
  parseData,
  parseInstanceData,
  parsePages,
  parseStyles,
  parseStyleSourceSelections,
} from "@webstudio-is/project-build/persistence";
import type { Instance, Prop } from "@webstudio-is/sdk";
import { commitBuildTransactions } from "~/services/api-build.server";
import { checkBuildTransactions } from "~/shared/sync/patch/organizeos-code-check.server";
import {
  createMemoryDb,
  fixtureAssets,
  fixtureBuildRow,
  memoryOrganizationId,
  memoryProjectId,
  otherProjectId,
  SNAPSHOT_CONTENT_COLUMNS,
  type MemoryDb,
} from "./__fixtures__/organizeos-agent-memory-db";
import { loadAgentBuild } from "./organizeos-agent-build.server";
import { snapshotClientOf } from "./organizeos-agent-snapshot.server";
import {
  externalHostsOf,
  readUndoStatus,
  runAgentWrite,
  type AgentWriteDeps,
  type AgentWriteRequest,
} from "./organizeos-agent-write.server";

const actorUserId = "8f14e45f-ceea-467f-a8f5-1f1f2d1f0b4e";
const MINUTE = 60_000;

type Commit = Omit<Parameters<AgentWriteDeps["commit"]>[0], "ctx">;

const recorded = ({
  ctx: _ctx,
  ...args
}: Parameters<AgentWriteDeps["commit"]>[0]) => structuredClone(args);

const setup = () => {
  const db = createMemoryDb();
  db.addProject(
    fixtureBuildRow({ projectId: memoryProjectId, buildId: "build-memory" })
  );
  db.addProject(
    fixtureBuildRow({
      projectId: otherProjectId,
      buildId: "build-other",
      idPrefix: "other-",
    })
  );
  let transactions = 0;
  let ids = 0;
  const commits: Commit[] = [];
  const operations: string[] = [];
  const deps: AgentWriteDeps = {
    now: db.now,
    newTransactionId: () => `organizeos-agent:tx-${(transactions += 1)}`,
    createId: () => `gen${(ids += 1)}`,
    commit: async (args) => {
      commits.push(recorded(args));
      return commitBuildTransactions(args);
    },
    loadAgentBuild: (ctx, organizationId) =>
      loadAgentBuild(ctx, organizationId, async (projectId) =>
        fixtureAssets(projectId)
      ),
    snapshotClient: snapshotClientOf,
  };
  const write = (
    operation: AgentWriteRequest["operation"],
    args: Record<string, unknown>,
    extra: { clientId?: string; organizationId?: string } = {}
  ) =>
    runAgentWrite(
      db.ctx,
      {
        organizationId: memoryOrganizationId,
        actorUserId,
        operation,
        args,
        ...extra,
      } as AgentWriteRequest,
      deps
    );
  return { db, deps, commits, operations, write };
};

const row = (db: MemoryDb) => db.devBuild();
const instancesOf = (db: MemoryDb) => parseInstanceData(row(db).instances);
const propsOf = (db: MemoryDb) => parseData<Prop>(row(db).props);
const childIds = (instance: Instance | undefined) =>
  (instance?.children ?? []).flatMap((child) =>
    child.type === "id" ? [child.value] : []
  );

/**
 * Tokens a person made in the builder, added to the stored build without a
 * save (version and transaction id unchanged): urlToken loads an image from
 * another host, rootVars holds custom properties, wideToken an inline size,
 * cropToken an object fit.
 */
const withPersonTokens = (db: MemoryDb) => {
  const sources = JSON.parse(row(db).styleSources) as unknown[];
  const styles = JSON.parse(row(db).styles) as unknown[];
  const token = (
    id: string,
    name: string,
    property: string,
    value: unknown
  ) => {
    sources.push({ type: "token", id, name });
    styles.push({ styleSourceId: id, breakpointId: "base", property, value });
  };
  token("urlToken", "remote", "backgroundImage", {
    type: "layers",
    value: [
      { type: "image", value: { type: "url", url: "https://x.example/a.png" } },
    ],
  });
  token("rootVars", "vars", "--brand-color", {
    type: "keyword",
    value: "navy",
  });
  token("wideToken", "wide", "inlineSize", {
    type: "unit",
    unit: "px",
    value: 200,
  });
  token("cropToken", "crop", "objectFit", { type: "keyword", value: "cover" });
  row(db).styleSources = JSON.stringify(sources);
  row(db).styles = JSON.stringify(styles);
};

/** Sets an element's stored selection without a save. */
const setSelection = (db: MemoryDb, instanceId: string, values: string[]) => {
  const selections = (
    JSON.parse(row(db).styleSourceSelections) as Array<{
      instanceId: string;
      values: string[];
    }>
  ).filter((item) => item.instanceId !== instanceId);
  selections.push({ instanceId, values });
  row(db).styleSourceSelections = JSON.stringify(selections);
};

const selectionOf = (db: MemoryDb, instanceId: string) =>
  parseStyleSourceSelections(row(db).styleSourceSelections).get(instanceId)
    ?.values;

const consoleSpies: Array<ReturnType<typeof vi.spyOn>> = [];
const logged: unknown[][] = [];

beforeEach(() => {
  for (const method of ["error", "warn", "info", "log"] as const) {
    consoleSpies.push(
      vi.spyOn(console, method).mockImplementation((...args) => {
        logged.push(args);
      })
    );
  }
});

afterEach(() => {
  // No log line carries a fixture text, HTML, value or id (plan ground rules).
  const text = JSON.stringify(logged);
  for (const secret of [
    "Welcome",
    "Hello",
    "example.org",
    "person-made embed",
    "<section",
    "<script",
    memoryProjectId,
    "build-memory",
    "heading",
    "homeBody",
    actorUserId,
  ]) {
    expect(text).not.toContain(secret);
  }
  logged.length = 0;
  for (const spy of consoleSpies.splice(0)) {
    spy.mockRestore();
  }
});

describe("each tool", () => {
  test("website_create_page creates the page with a string-literal title and description", async () => {
    const { db, commits, write } = setup();
    const answer = await write("website_create_page", {
      name: "Team",
      path: "/team",
      description: 'Our "team"',
    });
    expect(answer).toEqual({
      ok: true,
      result: {
        pageId: "gen1",
        rootElementId: "gen2",
        version: 8,
        undoAvailable: true,
        externalHosts: [],
      },
    });
    expect(commits).toHaveLength(1);
    expect(commits[0].transactions[0].id).toBe("organizeos-agent:tx-1");
    expect(commits[0].clientVersion).toBe(7);
    expect(
      commits[0].transactions[0].payload.map((change) => change.namespace)
    ).toEqual(["pages", "instances"]);
    const page = parsePages(row(db).pages).pages.get("gen1");
    expect(page).toMatchObject({
      name: "Team",
      path: "/team",
      title: JSON.stringify("Team"),
      rootInstanceId: "gen2",
      meta: { description: JSON.stringify('Our "team"') },
    });
    expect(instancesOf(db).get("gen2")).toEqual({
      type: "instance",
      id: "gen2",
      component: "ws:element",
      tag: "body",
      children: [],
    });
    expect(row(db).lastTransactionId).toBe("organizeos-agent:tx-1");
  });

  test("website_update_page changes only the named fields", async () => {
    const { db, commits, write } = setup();
    const answer = await write("website_update_page", {
      pageId: "about",
      name: "About us",
      path: "/about-us",
      title: "About us",
      description: "Who we are",
    });
    expect(answer).toMatchObject({
      ok: true,
      result: { pageId: "about", version: 8, undoAvailable: true },
    });
    expect(commits[0].transactions[0].payload).toEqual([
      expect.objectContaining({ namespace: "pages" }),
    ]);
    expect(parsePages(row(db).pages).pages.get("about")).toMatchObject({
      name: "About us",
      path: "/about-us",
      title: JSON.stringify("About us"),
      meta: { description: JSON.stringify("Who we are") },
    });
  });

  test("website_insert_html puts an existing token on a new element through its class (token reuse plan, A1-6)", async () => {
    const { db, write } = setup();
    const answer = await write("website_insert_html", {
      pageId: "home",
      parentId: "homeBody",
      position: 0,
      html: '<p class="brand">Hi</p>',
    });
    expect(answer).toMatchObject({
      ok: true,
      result: {
        tokenCount: 0,
        attachedTokenCount: 1,
        droppedClassCount: 0,
        droppedClassNames: [],
      },
    });
    const [id] = (answer as unknown as { result: { elementIds: string[] } })
      .result.elementIds;
    expect(
      parseStyleSourceSelections(row(db).styleSourceSelections).get(id)?.values
    ).toEqual(["brandToken"]);
    // the reference never became a record of its own
    expect(parseData(row(db).styleSources)).toEqual(
      parseData(
        fixtureBuildRow({ projectId: memoryProjectId, buildId: "x" })
          .styleSources
      )
    );
    expect(parseStyles(row(db).styles)).toEqual(
      parseStyles(
        fixtureBuildRow({ projectId: memoryProjectId, buildId: "x" }).styles
      )
    );
    expect(
      [...propsOf(db).values()].some((prop) => prop.instanceId === id)
    ).toBe(false);
  });

  test("website_insert_html inserts the filtered fragment and reports its counts", async () => {
    const { db, commits, write } = setup();
    const answer = await write("website_insert_html", {
      pageId: "home",
      parentId: "homeBody",
      position: 1,
      html: '<section><h2>New</h2><p>Text <a href="https://news.example/x" target="_blank">read</a></p><img src="asset:img1" alt="Logo"></section><link rel="x"><p class="nowhere">Two</p>',
    });
    expect(answer.ok).toBe(true);
    const result = (answer as { result: Record<string, unknown> }).result;
    expect(result).toMatchObject({
      elementCount: 6,
      tokenCount: 0,
      droppedCount: 1,
      droppedClassCount: 1,
      skippedSelectorCount: 0,
      attachedTokenCount: 0,
      droppedClassNames: ["nowhere"],
      version: 8,
      undoAvailable: true,
      externalHosts: ["news.example"],
    });
    const roots = result.elementIds as string[];
    expect(roots).toHaveLength(2);
    // the roots sit at the position, the parent's other children unchanged
    expect(childIds(instancesOf(db).get("homeBody"))).toEqual([
      "section",
      ...roots,
      "scoped",
    ]);
    expect(
      commits[0].transactions[0].payload.map((change) => change.namespace)
    ).toEqual(expect.arrayContaining(["instances", "props"]));
    // the image source is an asset of this project, not a URL
    const src = [...propsOf(db).values()].find(
      (prop) => prop.name === "src" && prop.instanceId !== "image"
    );
    expect(src).toMatchObject({ type: "asset", value: "img1" });
  });

  test("website_set_text replaces the text of the element", async () => {
    const { db, commits, write } = setup();
    expect(
      await write("website_set_text", {
        pageId: "home",
        elementId: "heading",
        text: "Hello there",
      })
    ).toEqual({
      ok: true,
      result: {
        elementId: "heading",
        version: 8,
        undoAvailable: true,
        externalHosts: [],
      },
    });
    expect(commits[0].transactions[0].payload).toEqual([
      {
        namespace: "instances",
        patches: [
          {
            op: "replace",
            path: ["heading", "children"],
            value: [{ type: "text", value: "Hello there" }],
          },
        ],
      },
    ]);
    expect(instancesOf(db).get("heading")?.children).toEqual([
      { type: "text", value: "Hello there" },
    ]);
  });

  test("website_set_attributes sets typed attributes and reports a new external host", async () => {
    const { db, commits, write } = setup();
    const answer = await write("website_set_attributes", {
      pageId: "home",
      elementId: "link",
      set: [
        { name: "href", value: "https://Elsewhere.example:8443/path?q=1" },
        { name: "title", value: "Donate now" },
      ],
    });
    expect(answer).toEqual({
      ok: true,
      result: {
        elementId: "link",
        version: 8,
        undoAvailable: true,
        externalHosts: ["elsewhere.example:8443"],
      },
    });
    expect(commits[0].transactions[0].payload).toEqual([
      expect.objectContaining({ namespace: "props" }),
    ]);
    const props = [...propsOf(db).values()].filter(
      (prop) => prop.instanceId === "link"
    );
    expect(props).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "href",
          type: "string",
          value: "https://Elsewhere.example:8443/path?q=1",
        }),
        expect.objectContaining({
          name: "title",
          type: "string",
          value: "Donate now",
        }),
      ])
    );
  });

  test("website_set_attributes removes an attribute", async () => {
    const { db, write } = setup();
    expect(
      await write("website_set_attributes", {
        pageId: "home",
        elementId: "link",
        remove: ["href"],
      })
    ).toMatchObject({ ok: true, result: { elementId: "link", version: 8 } });
    expect(propsOf(db).has("linkHref")).toBe(false);
  });

  test("website_set_attributes sets an image's asset and the runtime's width, height and alt beside it (B5)", async () => {
    const { db, commits, write } = setup();
    expect(
      await write("website_set_attributes", {
        pageId: "home",
        elementId: "image",
        set: [{ name: "src", value: "asset:img1" }],
      })
    ).toMatchObject({ ok: true, result: { elementId: "image" } });
    const props = commits[0].transactions[0].payload.find(
      (change) => change.namespace === "props"
    );
    expect(props).toBeDefined();
    const imageProps = [...propsOf(db).values()].filter(
      (prop) => prop.instanceId === "image"
    );
    expect(imageProps.find((prop) => prop.name === "src")).toMatchObject({
      type: "asset",
      value: "img1",
    });
  });

  test("website_set_styles writes local declarations on the breakpoint and state", async () => {
    const { db, commits, write } = setup();
    const answer = await write("website_set_styles", {
      pageId: "home",
      elementId: "heading",
      breakpointId: "bp767",
      state: ":hover",
      css: "color: red; padding: 8px 16px",
    });
    expect(answer).toMatchObject({
      ok: true,
      result: { elementId: "heading", version: 8, undoAvailable: true },
    });
    expect(
      (answer as unknown as { result: { changedCount: number } }).result
        .changedCount
    ).toBeGreaterThanOrEqual(2);
    expect(
      commits[0].transactions[0].payload.map((change) => change.namespace)
    ).toEqual(
      expect.arrayContaining([
        "styles",
        "styleSources",
        "styleSourceSelections",
      ])
    );
    const styles = [...parseStyles(row(db).styles).values()].filter(
      (style) => style.breakpointId === "bp767"
    );
    expect(styles.map((style) => [style.property, style.state])).toEqual(
      expect.arrayContaining([["color", ":hover"]])
    );
  });

  test("website_set_styles removes declarations", async () => {
    const { db, write } = setup();
    expect(
      await write("website_set_styles", {
        pageId: "home",
        elementId: "section",
        remove: ["padding-top"],
      })
    ).toMatchObject({
      ok: true,
      result: { elementId: "section", changedCount: 1 },
    });
    expect(
      [...parseStyles(row(db).styles).values()].some(
        (style) => style.property === "paddingTop"
      )
    ).toBe(false);
  });

  test("website_move_element moves an element to the position", async () => {
    const { db, commits, write } = setup();
    expect(
      await write("website_move_element", {
        pageId: "home",
        elementId: "heading",
        parentId: "homeBody",
        position: "end",
      })
    ).toMatchObject({ ok: true, result: { elementId: "heading", version: 8 } });
    // one change, to instances only: the move's own child-list patches
    expect(
      commits[0].transactions[0].payload.map((change) => change.namespace)
    ).toEqual(["instances"]);
    expect(childIds(instancesOf(db).get("homeBody"))).toEqual([
      "section",
      "scoped",
      "heading",
    ]);
  });

  test("website_duplicate_element copies an element after itself", async () => {
    const { db, write } = setup();
    const answer = await write("website_duplicate_element", {
      pageId: "home",
      elementId: "heading",
    });
    expect(answer).toMatchObject({ ok: true, result: { version: 8 } });
    const copy = (answer as unknown as { result: { elementId: string } }).result
      .elementId;
    expect(childIds(instancesOf(db).get("section")).slice(0, 2)).toEqual([
      "heading",
      copy,
    ]);
    expect(instancesOf(db).get(copy)).toMatchObject({
      component: "ws:element",
      tag: "h2",
      children: [{ type: "text", value: "Welcome" }],
    });
  });

  test("website_delete_element removes an element and its descendants", async () => {
    const { db, commits, write } = setup();
    expect(
      await write("website_delete_element", {
        pageId: "home",
        elementId: "para",
      })
    ).toMatchObject({ ok: true, result: { removedCount: 2, version: 8 } });
    expect(commits[0].transactions[0].payload).toEqual([
      expect.objectContaining({ namespace: "instances" }),
    ]);
    expect(instancesOf(db).has("para")).toBe(false);
    expect(instancesOf(db).has("strong")).toBe(false);
  });

  test("clientId is stored on the snapshot the write takes", async () => {
    const { db, write } = setup();
    await write(
      "website_set_text",
      { pageId: "home", elementId: "heading", text: "Hi" },
      { clientId: "mcp-client-1" }
    );
    expect(db.snapshots.get(memoryProjectId)).toMatchObject({
      clientId: "mcp-client-1",
      actorUserId,
    });
  });
});

describe("an id from another project answers not_found", () => {
  // the other project holds the same tree under "other-" ids
  test.each([
    ["website_update_page", { pageId: "other-about", name: "x" }],
    [
      "website_insert_html",
      {
        pageId: "other-home",
        parentId: "other-homeBody",
        position: 0,
        html: "<p>x</p>",
      },
    ],
    [
      "website_insert_html",
      {
        pageId: "home",
        parentId: "other-homeBody",
        position: 0,
        html: "<p>x</p>",
      },
    ],
    [
      "website_set_text",
      { pageId: "home", elementId: "other-heading", text: "x" },
    ],
    [
      "website_set_text",
      { pageId: "other-home", elementId: "heading", text: "x" },
    ],
    [
      "website_set_attributes",
      {
        pageId: "home",
        elementId: "other-link",
        set: [{ name: "title", value: "x" }],
      },
    ],
    [
      "website_set_styles",
      { pageId: "home", elementId: "other-heading", css: "color: red" },
    ],
    [
      "website_move_element",
      {
        pageId: "home",
        elementId: "heading",
        parentId: "other-homeBody",
        position: 0,
      },
    ],
    [
      "website_move_element",
      {
        pageId: "home",
        elementId: "other-heading",
        parentId: "homeBody",
        position: 0,
      },
    ],
    [
      "website_duplicate_element",
      { pageId: "home", elementId: "other-heading" },
    ],
    ["website_delete_element", { pageId: "home", elementId: "other-heading" }],
  ] as const)("%s with %j", async (operation, args) => {
    const { db, commits, write } = setup();
    const otherBefore = structuredClone(db.devBuild(otherProjectId));
    expect(await write(operation, args)).toEqual({
      ok: false,
      code: "not_found",
    });
    expect(commits).toHaveLength(0);
    expect(db.devBuild(otherProjectId)).toEqual(otherBefore);
  });

  test("an element on another page of this project answers not_found", async () => {
    const { commits, write } = setup();
    expect(
      await write("website_set_text", {
        pageId: "about",
        elementId: "heading",
        text: "x",
      })
    ).toEqual({ ok: false, code: "not_found" });
    expect(commits).toHaveLength(0);
  });

  test("an organization with no project, or a deleted one, answers not_found", async () => {
    const { db, commits, write } = setup();
    expect(
      await write(
        "website_set_text",
        { pageId: "home", elementId: "heading", text: "x" },
        { organizationId: "org-none" }
      )
    ).toEqual({ ok: false, code: "not_found" });
    db.projects.get(memoryProjectId)!.isDeleted = true;
    expect(
      await write("website_set_text", {
        pageId: "home",
        elementId: "heading",
        text: "x",
      })
    ).toEqual({ ok: false, code: "not_found" });
    expect(commits).toHaveLength(0);
  });
});

describe("busy", () => {
  const setText = { pageId: "home", elementId: "heading", text: "Hi" };

  test("a build saved by a browser inside the window is refused with busy and nothing is committed", async () => {
    const { db, commits, write } = setup();
    db.personSaves();
    db.advance(2 * MINUTE - 1);
    expect(await write("website_set_text", setText)).toEqual({
      ok: false,
      code: "busy",
    });
    expect(commits).toHaveLength(0);
    expect(db.snapshots.size).toBe(0);
  });

  test("outside the window it is accepted", async () => {
    const { db, write } = setup();
    db.personSaves();
    db.advance(2 * MINUTE);
    expect(await write("website_set_text", setText)).toMatchObject({
      ok: true,
    });
  });

  test("saved by the agent inside the window it is accepted", async () => {
    const { db, write } = setup();
    expect(await write("website_set_text", setText)).toMatchObject({
      ok: true,
    });
    // the commit's update time is now; the next agent write is not busy
    row(db).updatedAt = new Date(db.now()).toISOString();
    expect(
      await write("website_set_text", { ...setText, text: "Hi again" })
    ).toMatchObject({ ok: true, result: { version: 9 } });
  });

  test("a null transaction id inside the window is busy", async () => {
    const { db, write } = setup();
    row(db).updatedAt = new Date(db.now() - 1000).toISOString();
    row(db).lastTransactionId = null;
    expect(await write("website_set_text", setText)).toEqual({
      ok: false,
      code: "busy",
    });
  });

  test("a lost compare-and-swap retries once with a fresh transaction id", async () => {
    const { db, deps, commits, write } = setup();
    const commit = deps.commit;
    let lost = 1;
    deps.commit = async (args) => {
      if (lost > 0) {
        lost -= 1;
        commits.push(recorded(args));
        throw new TRPCError({ code: "CONFLICT", message: "moved" });
      }
      return commit(args);
    };
    expect(await write("website_set_text", setText)).toMatchObject({
      ok: true,
      result: { version: 8, undoAvailable: true },
    });
    expect(commits.map((item) => item.transactions[0].id)).toEqual([
      "organizeos-agent:tx-1",
      "organizeos-agent:tx-2",
    ]);
    expect(row(db).lastTransactionId).toBe("organizeos-agent:tx-2");
  });

  test("a second lost compare-and-swap answers busy", async () => {
    const { db, deps, write } = setup();
    deps.commit = async () => {
      throw new TRPCError({ code: "CONFLICT", message: "moved" });
    };
    expect(await write("website_set_text", setText)).toEqual({
      ok: false,
      code: "busy",
    });
    expect(row(db).version).toBe(7);
  });

  test("prepare answering moved reloads and retries once, then answers busy", async () => {
    const { db, deps, write } = setup();
    const load = deps.loadAgentBuild;
    let moves = 1;
    deps.loadAgentBuild = async (ctx, organizationId) => {
      const loaded = await load(ctx, organizationId);
      if (moves > 0) {
        moves -= 1;
        // a parallel agent write lands between the load and the prepare
        row(db).version += 1;
        row(db).lastTransactionId = "organizeos-agent:parallel";
      }
      return loaded;
    };
    expect(await write("website_set_text", setText)).toMatchObject({
      ok: true,
      result: { version: 9 },
    });

    const again = setup();
    const againLoad = again.deps.loadAgentBuild;
    again.deps.loadAgentBuild = async (ctx, organizationId) => {
      const loaded = await againLoad(ctx, organizationId);
      row(again.db).version += 1;
      row(again.db).lastTransactionId = "organizeos-agent:parallel";
      return loaded;
    };
    expect(await again.write("website_set_text", setText)).toEqual({
      ok: false,
      code: "busy",
    });
    expect(again.commits).toHaveLength(0);
  });
});

describe("snapshots", () => {
  const setText = (text: string) => ({
    pageId: "home",
    elementId: "heading",
    text,
  });
  const prepares = (db: MemoryDb) =>
    db.calls.filter(
      (call) =>
        call.kind === "rpc" && call.fn === "organizeos_agent_snapshot_prepare"
    );

  test("the first write takes a snapshot and the second keeps it", async () => {
    const { db, write } = setup();
    const original = { ...row(db) };
    await write("website_set_text", setText("One"));
    const first = { ...db.snapshots.get(memoryProjectId)! };
    expect(first).toMatchObject({
      baseVersion: 7,
      baseTransactionId: null,
      agentVersion: 8,
      agentTransactionId: "organizeos-agent:tx-1",
      pendingTransactionIds: [],
    });
    for (const column of SNAPSHOT_CONTENT_COLUMNS) {
      expect(first[column]).toBe(original[column]);
    }
    await write("website_set_text", setText("Two"));
    expect(db.snapshots.get(memoryProjectId)).toMatchObject({
      baseVersion: 7,
      agentVersion: 9,
      agentTransactionId: "organizeos-agent:tx-2",
      instances: original.instances,
    });
    expect(
      prepares(db).map((call) => (call as { args: unknown }).args)
    ).toEqual([
      {
        p_project_id: memoryProjectId,
        p_expected_version: 7,
        p_expected_transaction_id: null,
        p_pending_transaction_id: "organizeos-agent:tx-1",
        p_actor_user_id: actorUserId,
        p_client_id: null,
      },
      {
        p_project_id: memoryProjectId,
        p_expected_version: 8,
        p_expected_transaction_id: "organizeos-agent:tx-1",
        p_pending_transaction_id: "organizeos-agent:tx-2",
        p_actor_user_id: actorUserId,
        p_client_id: null,
      },
    ]);
  });

  test("a person's save between two agent writes takes a new one", async () => {
    const { db, write } = setup();
    await write("website_set_text", setText("One"));
    db.personSaves();
    db.advance(3 * MINUTE);
    const personMade = row(db).instances;
    await write("website_set_text", setText("Two"));
    expect(db.snapshots.get(memoryProjectId)).toMatchObject({
      baseVersion: 9,
      baseTransactionId: "browser-tx",
      agentVersion: 10,
      instances: personMade,
    });
  });

  test("a backup restore that brings the version back takes a new one", async () => {
    const { db, write } = setup();
    await write("website_set_text", setText("One"));
    // the restore comes after the busy window, so the agent's own save is
    // no longer recent
    db.advance(AGENT_BUSY_WINDOW_MS);
    // restore_development_build: the published build's version and
    // transaction id, updatedAt left alone (so not busy)
    row(db).version = 8;
    row(db).lastTransactionId = "published-tx";
    await write("website_set_text", setText("Two"));
    expect(db.snapshots.get(memoryProjectId)).toMatchObject({
      baseVersion: 8,
      baseTransactionId: "published-tx",
      agentVersion: 9,
    });
  });

  test("a write refused by a filter leaves no snapshot", async () => {
    const { db, commits, write } = setup();
    expect(
      await write("website_insert_html", {
        pageId: "home",
        parentId: "section",
        position: 0,
        html: "<script>alert(1)</script>",
      })
    ).toEqual({
      ok: false,
      code: "invalid_input",
      reason: "tag_not_allowed",
      detail: "script",
    });
    expect(prepares(db)).toHaveLength(0);
    expect(commits).toHaveLength(0);
    expect(db.snapshots.size).toBe(0);
  });

  test("a commit the build refuses answers change_not_allowed and deletes nothing (B3, B12)", async () => {
    const { db, deps, write } = setup();
    deps.commit = async () => {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "This change has a value that cannot be saved",
      });
    };
    expect(await write("website_set_text", setText("One"))).toEqual({
      ok: false,
      code: "invalid_input",
      reason: "change_not_allowed",
    });
    // prepare took it; it is inert until the next prepare replaces it
    expect(db.snapshots.get(memoryProjectId)).toMatchObject({
      agentVersion: null,
      pendingTransactionIds: ["organizeos-agent:tx-1"],
    });
    expect(
      db.calls.some((call) => call.kind === "from" && call.action === "delete")
    ).toBe(false);
    expect(await readUndoStatus(db.ctx, memoryOrganizationId, deps)).toEqual({
      ok: true,
      result: { undoAvailable: false, takenAt: null },
    });
  });

  test("a settle that keeps failing still answers ok, with undoAvailable false, and heals later (B3)", async () => {
    const { db, deps, write } = setup();
    db.fail("rpc:organizeos_agent_snapshot_settle", new Error("network"), 3);
    expect(await write("website_set_text", setText("One"))).toEqual({
      ok: true,
      result: {
        elementId: "heading",
        version: 8,
        undoAvailable: false,
        externalHosts: [],
      },
    });
    expect(row(db).version).toBe(8);
    expect(JSON.stringify(logged)).toContain("snapshot_settle_lost");
    expect(db.snapshots.get(memoryProjectId)?.agentVersion).toBe(null);
    // the undo status settles first, which records the lost pair
    expect(await readUndoStatus(db.ctx, memoryOrganizationId, deps)).toEqual({
      ok: true,
      result: {
        undoAvailable: true,
        takenAt: db.snapshots.get(memoryProjectId)!.createdAt,
      },
    });
  });

  test("a settle that fails once is retried", async () => {
    const { db, write } = setup();
    db.fail("rpc:organizeos_agent_snapshot_settle", new Error("network"), 2);
    expect(await write("website_set_text", setText("One"))).toMatchObject({
      ok: true,
      result: { undoAvailable: true },
    });
    expect(JSON.stringify(logged)).not.toContain("snapshot_settle_lost");
  });

  test("a prepare that throws answers nothing committed (the route answers unavailable)", async () => {
    const { db, commits, write } = setup();
    db.fail("rpc:organizeos_agent_snapshot_prepare", new Error("network"));
    await expect(write("website_set_text", setText("One"))).rejects.toThrow();
    expect(commits).toHaveLength(0);
    expect(row(db).version).toBe(7);
  });
});

describe("refusals reach the answer", () => {
  test.each([
    [
      "an insert with a script",
      "website_insert_html",
      {
        pageId: "home",
        parentId: "section",
        position: 0,
        html: "<p>x</p><script>alert(1)</script>",
      },
      { reason: "tag_not_allowed", detail: "script" },
    ],
    [
      "data-ws-tag on the legacy Box",
      "website_set_attributes",
      {
        pageId: "home",
        elementId: "box",
        set: [{ name: "data-ws-tag", value: "iframe" }],
      },
      { reason: "element_not_editable" },
    ],
    [
      "tag on the legacy Box",
      "website_set_attributes",
      {
        pageId: "home",
        elementId: "box",
        set: [{ name: "tag", value: "iframe" }],
      },
      { reason: "element_not_editable" },
    ],
    [
      "a javascript: href",
      "website_set_attributes",
      {
        pageId: "home",
        elementId: "link",
        set: [{ name: "href", value: "javascript:x" }],
      },
      { reason: "link_not_allowed" },
    ],
    [
      "an onclick",
      "website_set_attributes",
      {
        pageId: "home",
        elementId: "link",
        set: [{ name: "onclick", value: "x()" }],
      },
      { reason: "attribute_not_allowed", detail: "onclick" },
    ],
    [
      "a class",
      "website_set_attributes",
      {
        pageId: "home",
        elementId: "link",
        set: [{ name: "class", value: "x" }],
      },
      { reason: "attribute_not_allowed", detail: "class" },
    ],
    [
      "an external image source",
      "website_set_attributes",
      {
        pageId: "home",
        elementId: "image",
        set: [{ name: "src", value: "https://x.example/y.png" }],
      },
      { reason: "image_source_not_allowed" },
    ],
    [
      "an image of no asset of this site",
      "website_set_attributes",
      {
        pageId: "home",
        elementId: "image",
        set: [{ name: "src", value: "asset:elsewhere" }],
      },
      { reason: "image_not_found" },
    ],
    [
      "a font asset as an image source",
      "website_set_attributes",
      {
        pageId: "home",
        elementId: "image",
        set: [{ name: "src", value: "asset:font1" }],
      },
      { reason: "image_not_found" },
    ],
    [
      "a wrong attribute type",
      "website_set_attributes",
      {
        pageId: "home",
        elementId: "link",
        set: [{ name: "tabindex", value: "x" }],
      },
      { reason: "attribute_value_not_allowed", detail: "tabindex" },
    ],
    [
      "a url in a style",
      "website_set_styles",
      { pageId: "home", elementId: "heading", css: "background-image: url(x)" },
      { reason: "style_not_allowed", detail: "backgroundImage" },
    ],
    [
      "a rule in a style",
      "website_set_styles",
      {
        pageId: "home",
        elementId: "heading",
        css: "color: red} :root{--x: 1px",
      },
      { reason: "css_not_allowed" },
    ],
    [
      "an unknown breakpoint",
      "website_set_styles",
      {
        pageId: "home",
        elementId: "heading",
        breakpointId: "nope",
        css: "color: red",
      },
      { reason: "breakpoint_not_found" },
    ],
    [
      "a pattern path",
      "website_create_page",
      { name: "Blog", path: "/blog/:slug" },
      { reason: "path_not_allowed" },
    ],
    [
      "a platform path",
      "website_create_page",
      { name: "Give", path: "/donate" },
      { reason: "path_not_allowed" },
    ],
    [
      "a reserved path",
      "website_create_page",
      { name: "Api", path: "/api/x" },
      { reason: "path_not_allowed" },
    ],
    [
      "a path another page has",
      "website_create_page",
      { name: "About again", path: "/about" },
      { reason: "path_taken" },
    ],
    [
      "the home page's path",
      "website_update_page",
      { pageId: "home", path: "/home" },
      { reason: "path_not_allowed" },
    ],
    [
      "a delete of the SignupForm block",
      "website_delete_element",
      { pageId: "home", elementId: "signup" },
      { reason: "element_holds_data" },
    ],
    [
      "a delete of the ResourceForm",
      "website_delete_element",
      { pageId: "home", elementId: "resourceForm" },
      { reason: "element_holds_data" },
    ],
    [
      "a delete of the section holding them",
      "website_delete_element",
      { pageId: "home", elementId: "section" },
      { reason: "element_holds_data" },
    ],
    [
      "a delete of an element scoping a variable",
      "website_delete_element",
      { pageId: "home", elementId: "scoped" },
      { reason: "element_holds_data" },
    ],
    [
      "a delete of the page's body",
      "website_delete_element",
      { pageId: "home", elementId: "homeBody" },
      { reason: "element_not_editable" },
    ],
    [
      "set_text on a p with a strong",
      "website_set_text",
      { pageId: "home", elementId: "para", text: "x" },
      { reason: "element_has_children" },
    ],
    [
      "set_text on bound text",
      "website_set_text",
      { pageId: "home", elementId: "boundText", text: "x" },
      { reason: "element_has_children" },
    ],
    [
      "set_text on the embed",
      "website_set_text",
      { pageId: "home", elementId: "embed", text: "x" },
      { reason: "element_not_editable" },
    ],
    [
      "an insert under a parent holding text",
      "website_insert_html",
      {
        pageId: "home",
        parentId: "heading",
        position: 0,
        html: "<span>x</span>",
      },
      { reason: "parent_holds_text" },
    ],
    [
      "an insert into the embed",
      "website_insert_html",
      { pageId: "home", parentId: "embed", position: 0, html: "<p>x</p>" },
      { reason: "element_holds_code" },
    ],
    [
      "an insert into the collection",
      "website_insert_html",
      { pageId: "home", parentId: "collection", position: 0, html: "<p>x</p>" },
      { reason: "element_holds_data" },
    ],
    [
      "a move into the legacy Box",
      "website_move_element",
      { pageId: "home", elementId: "heading", parentId: "box", position: 0 },
      { reason: "element_not_editable" },
    ],
    [
      "a move into an image",
      "website_move_element",
      { pageId: "home", elementId: "heading", parentId: "image", position: 0 },
      { reason: "element_not_editable" },
    ],
    [
      "a move of the embed",
      "website_move_element",
      { pageId: "home", elementId: "embed", parentId: "homeBody", position: 0 },
      { reason: "element_holds_code" },
    ],
    [
      "a move of the page's body",
      "website_move_element",
      {
        pageId: "home",
        elementId: "homeBody",
        parentId: "section",
        position: 0,
      },
      { reason: "element_not_editable" },
    ],
    [
      "a duplicate of the legacy Box",
      "website_duplicate_element",
      { pageId: "home", elementId: "box" },
      { reason: "tag_not_allowed", detail: "Box" },
    ],
    [
      "an insert over 24,000 bytes in fewer characters",
      "website_insert_html",
      {
        pageId: "home",
        parentId: "section",
        position: 0,
        html: `<p>${"é".repeat(12_000)}</p>`,
      },
      { reason: "html_too_large" },
    ],
    [
      "an insert position past the end",
      "website_insert_html",
      { pageId: "home", parentId: "homeBody", position: 9, html: "<p>x</p>" },
      { reason: "operation_refused" },
    ],
  ] as const)("%s", async (_name, operation, args, refusal) => {
    const { db, commits, write } = setup();
    const before = { ...row(db) };
    expect(await write(operation, args)).toEqual({
      ok: false,
      code: "invalid_input",
      ...refusal,
    });
    expect(commits).toHaveLength(0);
    expect(row(db)).toEqual(before);
  });

  test("update_page leaves a bound title and a pattern path to a person (B7)", async () => {
    const { db, write } = setup();
    const pages = JSON.parse(row(db).pages) as {
      pages: Array<{ id: string; title: string; path: string }>;
    };
    const about = pages.pages.find((page) => page.id === "about")!;
    about.title = "$ws$dataSource$pageVar";
    about.path = "/about/:slug";
    row(db).pages = JSON.stringify(pages);
    for (const args of [
      { pageId: "about", title: "x" },
      { pageId: "about", path: "/about-us" },
    ]) {
      expect(await write("website_update_page", args)).toEqual({
        ok: false,
        code: "invalid_input",
        reason: "change_not_allowed",
        detail: "pages",
      });
    }
  });

  test("set_attributes leaves a bound attribute to a person (B7)", async () => {
    const { db, write } = setup();
    const props = JSON.parse(row(db).props) as Prop[];
    props.push({
      id: "linkBound",
      instanceId: "link",
      name: "title",
      type: "expression",
      value: "$ws$dataSource$pageVar",
    });
    row(db).props = JSON.stringify(props);
    for (const args of [
      { set: [{ name: "title", value: "x" }] },
      { remove: ["title"] },
    ]) {
      expect(
        await write("website_set_attributes", {
          pageId: "home",
          elementId: "link",
          ...args,
        })
      ).toEqual({
        ok: false,
        code: "invalid_input",
        reason: "element_holds_data",
      });
    }
  });
});

describe("noop", () => {
  test("setting a text to its current value commits nothing and takes no snapshot", async () => {
    const { db, commits, write } = setup();
    expect(
      await write("website_set_text", {
        pageId: "home",
        elementId: "heading",
        text: "Welcome",
      })
    ).toEqual({
      ok: true,
      result: {
        elementId: "heading",
        version: 7,
        undoAvailable: false,
        externalHosts: [],
      },
    });
    expect(commits).toHaveLength(0);
    expect(db.snapshots.size).toBe(0);
  });
});

describe("restore", () => {
  const restore = (write: ReturnType<typeof setup>["write"]) =>
    write("website_restore_snapshot", {});

  const edit = async (write: ReturnType<typeof setup>["write"]) => {
    expect(
      await write("website_insert_html", {
        pageId: "home",
        parentId: "homeBody",
        position: "end",
        html: '<style>.agent-card{padding:8px}</style><section class="agent-card"><h2>Added</h2><a href="https://added.example">x</a></section>',
      })
    ).toMatchObject({ ok: true });
    expect(
      await write("website_set_text", {
        pageId: "home",
        elementId: "heading",
        text: "Changed",
      })
    ).toMatchObject({ ok: true });
    expect(
      await write("website_delete_element", {
        pageId: "home",
        elementId: "para",
      })
    ).toMatchObject({ ok: true });
  };

  test("a restore returns the six namespaces exactly and nothing else", async () => {
    const { db, commits, write } = setup();
    const original = { ...row(db) };
    await edit(write);
    expect(row(db).version).toBe(10);
    // a catalog sync between the edits and the restore: no version change
    const synced = JSON.parse(row(db).resources) as Array<{ url: string }>;
    synced[0].url = JSON.stringify("https://app.organizeos.org/api/synced");
    row(db).resources = JSON.stringify(synced);
    const syncedResources = row(db).resources;
    const dataSources = row(db).dataSources;

    const answer = await restore(write);
    expect(answer).toEqual({
      ok: true,
      result: { version: 11, undoAvailable: false, externalHosts: [] },
    });
    const committed = commits.at(-1)!.transactions[0];
    expect(committed.id.startsWith("organizeos-agent:")).toBe(true);
    expect(committed.payload.map((change) => change.namespace)).toEqual([
      "pages",
      "instances",
      "props",
      "styles",
      "styleSources",
      "styleSourceSelections",
    ]);
    for (const change of committed.payload) {
      expect(change.patches).toHaveLength(1);
      expect(change.patches[0]).toMatchObject({ op: "replace", path: [] });
    }
    // the six columns are what they were before the first write
    expect(parsePages(row(db).pages)).toEqual(parsePages(original.pages));
    expect(parseInstanceData(row(db).instances)).toEqual(
      parseInstanceData(original.instances)
    );
    expect(parseData(row(db).props)).toEqual(parseData(original.props));
    expect(parseStyles(row(db).styles)).toEqual(parseStyles(original.styles));
    expect(parseData(row(db).styleSources)).toEqual(
      parseData(original.styleSources)
    );
    expect(parseStyleSourceSelections(row(db).styleSourceSelections)).toEqual(
      parseStyleSourceSelections(original.styleSourceSelections)
    );
    // spec 13.8, restore after a catalog sync: the sync's change stays
    expect(row(db).resources).toBe(syncedResources);
    expect(row(db).dataSources).toBe(dataSources);
    // the snapshot is spent: no agent pair, the restore's id its one pending
    expect(db.snapshots.get(memoryProjectId)).toMatchObject({
      agentVersion: null,
      agentTransactionId: null,
      pendingTransactionIds: [row(db).lastTransactionId],
    });
    expect(await restore(write)).toEqual({
      ok: false,
      code: "not_available",
      reason: "nothing_to_restore",
    });
  });

  test("a restore after a person's change answers draft_changed", async () => {
    const { db, write } = setup();
    await edit(write);
    db.personSaves();
    db.advance(3 * MINUTE);
    const before = { ...row(db) };
    expect(await restore(write)).toEqual({
      ok: false,
      code: "not_available",
      reason: "draft_changed",
    });
    expect(row(db)).toEqual(before);
  });

  test("a restore passes the busy check", async () => {
    const { db, write } = setup();
    await edit(write);
    db.personSaves();
    expect(await restore(write)).toEqual({ ok: false, code: "busy" });
  });

  test("a restore after a published-backup restore answers draft_changed", async () => {
    const { db, write } = setup();
    await edit(write);
    // the restore comes after the busy window, so the agent's own save is
    // no longer recent
    db.advance(AGENT_BUSY_WINDOW_MS);
    // the version goes back to an older number with the backup's transaction id
    row(db).version = 8;
    row(db).lastTransactionId = "backup-tx";
    expect(await restore(write)).toEqual({
      ok: false,
      code: "not_available",
      reason: "draft_changed",
    });
  });

  test("a restore the save check refuses answers restore_refused and changes nothing", async () => {
    const { db, write } = setup();
    await edit(write);
    // a person's older record that fails today's save check, which the
    // agent's edits had removed: restoring it brings it back
    const snapshot = db.snapshots.get(memoryProjectId)!;
    const props = JSON.parse(snapshot.props) as Prop[];
    props.push({
      id: "oldExpression",
      instanceId: "heading",
      name: "title",
      type: "expression",
      value: "a()",
    });
    snapshot.props = JSON.stringify(props);
    const before = { ...row(db) };
    expect(await restore(write)).toEqual({
      ok: false,
      code: "not_available",
      reason: "restore_refused",
    });
    expect(row(db)).toEqual(before);
    expect(db.snapshots.has(memoryProjectId)).toBe(true);
  });

  test("with no snapshot, or one never settled, the answer is nothing_to_restore", async () => {
    const { db, deps, write } = setup();
    expect(await restore(write)).toEqual({
      ok: false,
      code: "not_available",
      reason: "nothing_to_restore",
    });
    deps.commit = async () => {
      throw new TRPCError({ code: "BAD_REQUEST", message: "no" });
    };
    await write("website_set_text", {
      pageId: "home",
      elementId: "heading",
      text: "x",
    });
    expect(db.snapshots.get(memoryProjectId)?.agentVersion).toBe(null);
    expect(await restore(write)).toEqual({
      ok: false,
      code: "not_available",
      reason: "nothing_to_restore",
    });
  });

  test("a restore settles first, so a lost settle does not block it (B3)", async () => {
    const { db, write } = setup();
    db.fail("rpc:organizeos_agent_snapshot_settle", new Error("network"), 3);
    await write("website_set_text", {
      pageId: "home",
      elementId: "heading",
      text: "Changed",
    });
    expect(db.snapshots.get(memoryProjectId)?.agentVersion).toBe(null);
    expect(await restore(write)).toMatchObject({
      ok: true,
      result: { undoAvailable: false },
    });
    expect(instancesOf(db).get("heading")?.children).toEqual([
      { type: "text", value: "Welcome" },
    ]);
  });

  test.each([
    ["Form without the identity marker", "Form", false, "WebhookForm"],
    ["Form with the identity marker", "Form", true, "ResourceForm"],
    // NativeForm is stored back as it was; the loader migrates it on read
    ["NativeForm", "NativeForm", false, "NativeForm"],
  ])(
    "a snapshot holding a legacy %s is restored (B4)",
    async (_name, component, marker, migrated) => {
      const { db, write } = setup();
      const instances = JSON.parse(row(db).instances) as Instance[];
      const form = instances.find(
        (instance) => instance.id === "resourceForm"
      )!;
      form.component = component;
      row(db).instances = JSON.stringify(instances);
      if (marker) {
        const pages = JSON.parse(row(db).pages) as Record<string, unknown>;
        pages.formComponentIdentityVersion = 1;
        row(db).pages = JSON.stringify(pages);
      }
      expect(
        await write("website_set_text", {
          pageId: "home",
          elementId: "heading",
          text: "Changed",
        })
      ).toMatchObject({ ok: true });
      expect(
        (
          JSON.parse(db.snapshots.get(memoryProjectId)!.instances) as Instance[]
        ).find((instance) => instance.id === "resourceForm")?.component
      ).toBe(component);
      expect(await restore(write)).toMatchObject({ ok: true });
      const restored = instancesOf(db);
      expect(restored.get("heading")?.children).toEqual([
        { type: "text", value: "Welcome" },
      ]);
      // the commit path normalizes the legacy form against the build
      expect(restored.get("resourceForm")?.component).toBe(migrated);
    }
  );

  test("a restore reports the external hosts it brings back", async () => {
    const { db, write } = setup();
    await write("website_set_attributes", {
      pageId: "home",
      elementId: "link",
      remove: ["href"],
    });
    expect(propsOf(db).has("linkHref")).toBe(false);
    expect(await restore(write)).toMatchObject({
      ok: true,
      result: { externalHosts: ["example.org"] },
    });
  });
});

describe("the undo status", () => {
  test("true with takenAt after an agent write; false after a person's save; false with no row", async () => {
    const { db, deps, write } = setup();
    const status = () => readUndoStatus(db.ctx, memoryOrganizationId, deps);
    expect(await status()).toEqual({
      ok: true,
      result: { undoAvailable: false, takenAt: null },
    });
    await write("website_set_text", {
      pageId: "home",
      elementId: "heading",
      text: "x",
    });
    expect(await status()).toEqual({
      ok: true,
      result: {
        undoAvailable: true,
        takenAt: new Date(db.now()).toISOString(),
      },
    });
    db.personSaves();
    expect(await status()).toEqual({
      ok: true,
      result: { undoAvailable: false, takenAt: null },
    });
    expect(await readUndoStatus(db.ctx, "org-none", deps)).toEqual({
      ok: false,
      code: "not_found",
    });
  });
});

describe("disclosure", () => {
  test("externalHostsOf lists the hosts of added or changed absolute links only", () => {
    const prop = (id: string, value: string, name = "href"): [string, Prop] => [
      id,
      { id, instanceId: "a", name, type: "string", value },
    ];
    const before = {
      props: new Map([
        prop("same", "https://same.example/x"),
        prop("old", "https://old.example"),
      ]),
    };
    const after = {
      props: new Map([
        prop("same", "https://same.example/x"),
        prop("old", "https://changed.example/y"),
        prop("new", "http://NEW.example:8080/z"),
        prop("dup", "https://new.example:8080/other"),
        prop("path", "/donate"),
        prop("mail", "mailto:a@b.example"),
        prop("title", "https://not-a-link.example", "title"),
      ]),
    };
    expect(externalHostsOf(before as never, after as never)).toEqual([
      "changed.example",
      "new.example:8080",
    ]);
  });
});

describe("the save check", () => {
  test("checkBuildTransactions accepts each mapped tool's real payload", async () => {
    const { db, deps, write } = setup();
    const statuses: string[] = [];
    const commit = deps.commit;
    deps.commit = async (args) => {
      const checked = await checkBuildTransactions(
        args.ctx,
        args.buildId,
        args.clientVersion,
        args.transactions
      );
      statuses.push(checked.status);
      return commit(args);
    };
    const writes: Array<
      [AgentWriteRequest["operation"], Record<string, unknown>]
    > = [
      [
        "website_create_page",
        { name: "Team", path: "/team", title: "Team", description: "Us" },
      ],
      [
        "website_update_page",
        {
          pageId: "about",
          name: "About us",
          title: "About",
          description: "Who",
        },
      ],
      [
        "website_insert_html",
        {
          pageId: "home",
          parentId: "homeBody",
          position: "end",
          html: '<style>.card{padding:8px}@media (max-width: 767px){.card{padding:4px}}</style><section class="card"><h2>T</h2><a href="https://x.example" target="_blank" rel="noopener">x</a><img src="asset:img1" alt="a"></section>',
        },
      ],
      [
        "website_set_text",
        { pageId: "home", elementId: "heading", text: "New" },
      ],
      [
        "website_set_attributes",
        {
          pageId: "home",
          elementId: "link",
          set: [{ name: "title", value: "t" }],
        },
      ],
      [
        "website_set_attributes",
        { pageId: "home", elementId: "link", remove: ["title"] },
      ],
      [
        "website_set_attributes",
        {
          pageId: "home",
          elementId: "image",
          set: [{ name: "src", value: "asset:img1" }],
        },
      ],
      [
        "website_set_styles",
        { pageId: "home", elementId: "heading", css: "color: red" },
      ],
      [
        "website_set_styles",
        { pageId: "home", elementId: "heading", remove: ["color"] },
      ],
      [
        "website_move_element",
        {
          pageId: "home",
          elementId: "heading",
          parentId: "homeBody",
          position: 0,
        },
      ],
      ["website_duplicate_element", { pageId: "home", elementId: "heading" }],
      ["website_delete_element", { pageId: "home", elementId: "para" }],
      [
        "website_attach_token",
        { pageId: "home", tokenId: "brandToken", elementIds: ["heading"] },
      ],
      [
        "website_attach_token",
        {
          pageId: "home",
          tokenId: "brandToken",
          elementIds: ["heading"],
          detach: true,
        },
      ],
      ["website_restore_snapshot", {}],
    ];
    for (const [operation, args] of writes) {
      expect(await write(operation, args), operation).toMatchObject({
        ok: true,
      });
    }
    expect(statuses).toEqual(writes.map(() => "passed"));
    expect(db.snapshots.get(memoryProjectId)?.agentVersion).toBe(null);
  });

  test("a hostile payload that somehow passed the filters is still refused at the commit", async () => {
    const { db, write } = setup();
    const before = { ...row(db) };
    const hostile = [
      [
        {
          namespace: "instances",
          patches: [
            { op: "replace", path: ["heading", "tag"], value: "script" },
          ],
        },
      ],
      [
        {
          namespace: "props",
          patches: [
            {
              op: "add",
              path: ["evil"],
              value: {
                id: "evil",
                instanceId: "heading",
                name: "title",
                type: "expression",
                value: "a()",
              },
            },
          ],
        },
      ],
    ];
    for (const payload of hostile) {
      // the engine's own commit call, with an agent transaction id
      await expect(
        commitBuildTransactions({
          ctx: db.ctx,
          projectId: memoryProjectId,
          buildId: "build-memory",
          clientVersion: 7,
          transactions: [{ id: "organizeos-agent:hostile", payload }] as never,
        })
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    }
    expect(row(db)).toEqual(before);
    // and the engine answers such a refusal without committing anything
    expect(
      await write("website_set_text", {
        pageId: "home",
        elementId: "heading",
        text: "ok",
      })
    ).toMatchObject({ ok: true });
  });
});

describe("filter, then commit", () => {
  test("nothing reaches the commit without the payload filter: one call site, inside commitThroughFilters", () => {
    const source = readFileSync(
      fileURLToPath(
        new URL("./organizeos-agent-write.server.ts", import.meta.url)
      ),
      "utf8"
    );
    const calls = source.match(/\bdeps\.commit\(|\bcommitBuildTransactions\(/g);
    expect(calls).toEqual(["deps.commit("]);
    const owner = source.indexOf("const commitThroughFilters = async");
    const filter = source.indexOf("filterAgentPayload({", owner);
    const commit = source.indexOf("deps.commit(", owner);
    expect(owner).toBeGreaterThan(-1);
    expect(filter).toBeGreaterThan(owner);
    expect(commit).toBeGreaterThan(filter);
    // and the next top-level declaration comes after the commit
    expect(source.indexOf("\nconst ", owner + 1)).toBeGreaterThan(commit);

    // commitBuildTransactions is named only in the header comment, its import,
    // the dependency's type and the default commit dependency, never called
    const named = [...source.matchAll(/commitBuildTransactions/g)].map(
      (match) =>
        source
          .slice(
            source.lastIndexOf("\n", match.index) + 1,
            source.indexOf("\n", match.index)
          )
          .trim()
    );
    expect(named).toEqual([
      "// id, and commitBuildTransactions with that id (the fork's save check runs",
      'import { commitBuildTransactions } from "~/services/api-build.server";',
      "commit: typeof commitBuildTransactions;",
      "commit: commitBuildTransactions,",
    ]);
  });

  test("the write module, the reads, the loader and the route never write the build themselves", () => {
    const read = (path: string) =>
      readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
    for (const path of [
      "./organizeos-agent-write.server.ts",
      "./organizeos-agent-reads.server.ts",
      "./organizeos-agent-build.server.ts",
      "../../routes/internal.organizeos-agent.tsx",
    ]) {
      const source = read(path);
      expect(source, path).not.toMatch(/\bpatchBuild\b|patchLoadedBuild/);
      expect(source, path).not.toMatch(/\.(update|insert|upsert|delete)\(/);
    }
    // the store writes only its own table: one update, no delete or insert
    const store = read("./organizeos-agent-snapshot.server.ts");
    expect(store).not.toMatch(/\.(insert|upsert|delete)\(/);
    expect(store.match(/\.update\(/g)).toHaveLength(1);
    expect(store).not.toMatch(/from\("Build"\)/);
    expect(store).toContain('SNAPSHOT_TABLE = "OrganizeosAgentSnapshot"');
  });

  test("every tool's committed payload is exactly the payload the filter accepted", async () => {
    const { commits, write } = setup();
    filterCalls.length = 0;
    const accepted: unknown[] = [];
    const tools: Array<
      [AgentWriteRequest["operation"], Record<string, unknown>]
    > = [
      ["website_create_page", { name: "Team", path: "/team" }],
      ["website_update_page", { pageId: "about", name: "About us" }],
      [
        "website_insert_html",
        {
          pageId: "home",
          parentId: "homeBody",
          position: "end",
          html: "<section><h2>New</h2></section>",
        },
      ],
      ["website_set_text", { pageId: "home", elementId: "heading", text: "x" }],
      [
        "website_set_attributes",
        {
          pageId: "home",
          elementId: "link",
          set: [{ name: "title", value: "t" }],
        },
      ],
      [
        "website_set_styles",
        { pageId: "home", elementId: "heading", css: "color: red" },
      ],
      [
        "website_move_element",
        {
          pageId: "home",
          elementId: "heading",
          parentId: "homeBody",
          position: 0,
        },
      ],
      ["website_duplicate_element", { pageId: "home", elementId: "heading" }],
      ["website_delete_element", { pageId: "home", elementId: "para" }],
      [
        "website_attach_token",
        { pageId: "home", tokenId: "brandToken", elementIds: ["heading"] },
      ],
      ["website_restore_snapshot", {}],
    ];
    for (const [operation, args] of tools) {
      const before = filterCalls.length;
      expect(await write(operation, args), operation).toMatchObject({
        ok: true,
      });
      const calls = filterCalls.slice(before);
      // one filter call per committed attempt, and it accepted
      expect(
        calls.map((call) => call.ok),
        operation
      ).toEqual([true]);
      accepted.push(calls[0].payload);
    }
    expect(commits).toHaveLength(tools.length);
    commits.forEach((commit, index) => {
      expect(commit.transactions).toHaveLength(1);
      expect(commit.transactions[0].id).toMatch(/^organizeos-agent:tx-\d+$/);
      expect(commit.transactions[0].payload).toEqual(accepted[index]);
    });
  });

  test("a payload the filter refuses never reaches the commit", async () => {
    const { commits, write } = setup();
    filterCalls.length = 0;
    // passes the input builder, refused by the payload filter (E1a: a copy of
    // an element whose subtree is outside the insert list)
    expect(
      await write("website_duplicate_element", {
        pageId: "home",
        elementId: "box",
      })
    ).toMatchObject({ ok: false, reason: "tag_not_allowed" });
    expect(filterCalls.map((call) => call.ok)).toEqual([false]);
    expect(commits).toHaveLength(0);
  });
});

describe("old data a person saved (review finding 1)", () => {
  const withBogus = (db: MemoryDb, kind: "prop" | "style") => {
    if (kind === "prop") {
      const props = JSON.parse(row(db).props) as unknown[];
      props.push({
        id: "bogusProp",
        instanceId: "aboutText",
        name: "title",
        type: "bogus",
        value: 1,
      });
      row(db).props = JSON.stringify(props);
    } else {
      const styles = JSON.parse(row(db).styles) as unknown[];
      styles.push({
        styleSourceId: "sectionLocal",
        breakpointId: "base",
        property: "marginTop",
        value: { type: "nonsense" },
      });
      row(db).styles = JSON.stringify(styles);
    }
  };

  test.each(["prop", "style"] as const)(
    "a snapshot holding a %s of an unknown type answers restore_refused, twice, and changes nothing",
    async (kind) => {
      const { db, commits, write } = setup();
      withBogus(db, kind);
      expect(
        await write("website_set_text", {
          pageId: "home",
          elementId: "heading",
          text: "Changed",
        })
      ).toMatchObject({ ok: true, result: { undoAvailable: true } });
      const before = { ...row(db) };
      const committed = commits.length;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        expect(await write("website_restore_snapshot", {})).toEqual({
          ok: false,
          code: "not_available",
          reason: "restore_refused",
        });
      }
      expect(row(db)).toEqual(before);
      expect(commits).toHaveLength(committed);
      expect(db.snapshots.get(memoryProjectId)?.agentVersion).toBe(8);
    }
  );

  test("a validation error thrown by the commit is an answer, never a 500", async () => {
    const { deps, write } = setup();
    deps.commit = async () => {
      throw Object.assign(new Error("invalid"), {
        name: "ZodError",
        issues: [],
      });
    };
    expect(
      await write("website_set_text", {
        pageId: "home",
        elementId: "heading",
        text: "x",
      })
    ).toEqual({
      ok: false,
      code: "invalid_input",
      reason: "change_not_allowed",
    });
  });
});

describe("a page's other meta (review finding 3)", () => {
  test.each([[[]], [[{ property: "og:type", content: "website" }]]])(
    "a description update on a page with meta.custom %j changes only the description",
    async (custom) => {
      const { db, commits, write } = setup();
      const pages = JSON.parse(row(db).pages) as {
        pages: Array<{ id: string; meta: Record<string, unknown> }>;
      };
      pages.pages.find((page) => page.id === "about")!.meta.custom = custom;
      row(db).pages = JSON.stringify(pages);
      expect(
        await write("website_update_page", {
          pageId: "about",
          description: "New words",
        })
      ).toMatchObject({ ok: true, result: { pageId: "about" } });
      const about = parsePages(row(db).pages).pages.get("about")!;
      expect(about.meta).toEqual({
        description: JSON.stringify("New words"),
        custom,
      });
      const patches = commits[0].transactions[0].payload.flatMap(
        (change) => change.patches
      );
      expect(patches).toEqual([
        {
          op: "replace",
          path: ["pages", "about", "meta", "description"],
          value: JSON.stringify("New words"),
        },
      ]);
      expect(
        await write("website_update_page", { pageId: "about", title: "T" })
      ).toMatchObject({ ok: true });
      expect(parsePages(row(db).pages).pages.get("about")!.meta.custom).toEqual(
        custom
      );
    }
  );
});

describe("who saved last (review finding 5)", () => {
  const setText = (text: string) => ({
    pageId: "home",
    elementId: "heading",
    text,
  });

  test("a person's save with a forged agent id seconds ago answers busy", async () => {
    const { db, write } = setup();
    await write("website_set_text", setText("One"));
    db.personSaves(memoryProjectId, "organizeos-agent:forged");
    db.advance(5_000);
    expect(await write("website_set_text", setText("Two"))).toEqual({
      ok: false,
      code: "busy",
    });
  });

  test("an agent-prefixed id with no snapshot row answers busy", async () => {
    const { db, write } = setup();
    db.personSaves(memoryProjectId, "organizeos-agent:no-row");
    expect(db.snapshots.size).toBe(0);
    expect(await write("website_set_text", setText("One"))).toEqual({
      ok: false,
      code: "busy",
    });
  });

  test("a real agent commit seconds ago is not busy, settled or only pending", async () => {
    const { db, write } = setup();
    await write("website_set_text", setText("One"));
    row(db).updatedAt = new Date(db.now()).toISOString();
    expect(await write("website_set_text", setText("Two"))).toMatchObject({
      ok: true,
      result: { undoAvailable: true },
    });
    // the settle is lost three times: the commit's id is still pending
    db.fail("rpc:organizeos_agent_snapshot_settle", { code: "08006" }, 3);
    row(db).updatedAt = new Date(db.now()).toISOString();
    expect(await write("website_set_text", setText("Three"))).toMatchObject({
      ok: true,
      result: { undoAvailable: false },
    });
    expect(db.snapshots.get(memoryProjectId)?.pendingTransactionIds).toContain(
      row(db).lastTransactionId
    );
    row(db).updatedAt = new Date(db.now()).toISOString();
    expect(await write("website_set_text", setText("Four"))).toMatchObject({
      ok: true,
      result: { undoAvailable: true },
    });
  });

  test("a write right after a restore is not busy, and undo stays unavailable", async () => {
    const { db, deps, write } = setup();
    await write("website_set_text", setText("One"));
    expect(await write("website_restore_snapshot", {})).toMatchObject({
      ok: true,
    });
    row(db).updatedAt = new Date(db.now()).toISOString();
    expect(await readUndoStatus(db.ctx, memoryOrganizationId, deps)).toEqual({
      ok: true,
      result: { undoAvailable: false, takenAt: null },
    });
    expect(await write("website_set_text", setText("Two"))).toMatchObject({
      ok: true,
      result: { undoAvailable: true },
    });
    // the next write retook the snapshot from the restored build
    expect(db.snapshots.get(memoryProjectId)).toMatchObject({
      baseVersion: 9,
      agentVersion: 10,
    });
  });

  test("a restore whose spent mark is lost leaves the next write busy for the window", async () => {
    const { db, write } = setup();
    await write("website_set_text", setText("One"));
    db.fail("OrganizeosAgentSnapshot:update", { code: "08006" });
    expect(await write("website_restore_snapshot", {})).toMatchObject({
      ok: true,
    });
    expect(JSON.stringify(logged)).toContain("snapshot_spend_lost");
    row(db).updatedAt = new Date(db.now()).toISOString();
    expect(await write("website_set_text", setText("Two"))).toEqual({
      ok: false,
      code: "busy",
    });
    db.advance(2 * MINUTE);
    expect(await write("website_set_text", setText("Two"))).toMatchObject({
      ok: true,
    });
  });
});

describe("removing attributes (review finding 7)", () => {
  test.each([
    ["class", { reason: "attribute_not_allowed", detail: "class" }],
    ["onclick", { reason: "attribute_not_allowed", detail: "onclick" }],
    ["data-foo", { reason: "attribute_not_allowed", detail: "data-foo" }],
    ["srcset", { reason: "image_source_not_allowed" }],
  ])("removing %s is refused as setting it is", async (name, refusal) => {
    const { commits, write } = setup();
    expect(
      await write("website_set_attributes", {
        pageId: "home",
        elementId: "link",
        remove: [name],
      })
    ).toEqual({ ok: false, code: "invalid_input", ...refusal });
    expect(commits).toHaveLength(0);
  });

  test.each(["title", "href"])("removing %s is accepted", async (name) => {
    const { write } = setup();
    expect(
      await write("website_set_attributes", {
        pageId: "home",
        elementId: "link",
        remove: [name],
      })
    ).toMatchObject({ ok: true });
  });
});

describe("every failure's reason and detail (review finding 2)", () => {
  const classes = (count: number) =>
    `<style>${Array.from({ length: count }, (_, index) => `.c${index}{color:red}`).join("")}</style>${Array.from({ length: count }, (_, index) => `<p class="c${index}">x</p>`).join("")}`;
  const nested = (depth: number) =>
    `${"<div>".repeat(depth)}x${"</div>".repeat(depth)}`;
  const cases: Array<
    [
      string,
      AgentWriteRequest["operation"],
      Record<string, unknown>,
      ((db: MemoryDb) => void)?,
    ]
  > = [
    [
      "html_too_large",
      "website_insert_html",
      {
        pageId: "home",
        parentId: "section",
        position: 0,
        html: `<p>${"é".repeat(12_000)}</p>`,
      },
    ],
    [
      "tag_not_allowed",
      "website_insert_html",
      {
        pageId: "home",
        parentId: "section",
        position: 0,
        html: "<iframe></iframe>",
      },
    ],
    [
      "style_block_not_allowed",
      "website_insert_html",
      {
        pageId: "home",
        parentId: "section",
        position: 0,
        html: "<style>div{color:red}</style><p>x</p>",
      },
    ],
    [
      "attribute_not_allowed (hostile name)",
      "website_set_attributes",
      {
        pageId: "home",
        elementId: "link",
        set: [{ name: "on click <b>", value: "x" }],
      },
    ],
    [
      "attribute_not_allowed (hostile remove)",
      "website_set_attributes",
      { pageId: "home", elementId: "link", remove: ["on click <b>"] },
    ],
    [
      "attribute_value_not_allowed",
      "website_set_attributes",
      {
        pageId: "home",
        elementId: "link",
        set: [{ name: "target", value: "evil" }],
      },
    ],
    [
      "link_not_allowed",
      "website_set_attributes",
      {
        pageId: "home",
        elementId: "link",
        set: [{ name: "href", value: "javascript:x" }],
      },
    ],
    [
      "image_source_not_allowed",
      "website_set_attributes",
      {
        pageId: "home",
        elementId: "image",
        set: [{ name: "src", value: "https://x" }],
      },
    ],
    [
      "image_not_found",
      "website_set_attributes",
      {
        pageId: "home",
        elementId: "image",
        set: [{ name: "src", value: "asset:nope" }],
      },
    ],
    [
      "style_not_allowed (88-character property)",
      "website_set_styles",
      { pageId: "home", elementId: "heading", remove: [`a${"b".repeat(87)}`] },
    ],
    [
      "style_not_allowed",
      "website_set_styles",
      { pageId: "home", elementId: "heading", css: "background-image: url(x)" },
    ],
    [
      "state_not_allowed",
      "website_insert_html",
      {
        pageId: "home",
        parentId: "section",
        position: 0,
        html: '<style>.a:nth-child(2){color:red}</style><p class="a">x</p>',
      },
    ],
    [
      "css_not_allowed",
      "website_set_styles",
      {
        pageId: "home",
        elementId: "heading",
        css: "color: red} :root{--x: 1px",
      },
    ],
    [
      "root_style_not_allowed",
      "website_insert_html",
      {
        pageId: "home",
        parentId: "section",
        position: 0,
        html: "<style>:root{--x:1px}</style><p>x</p>",
      },
    ],
    [
      "token_exists",
      "website_insert_html",
      {
        pageId: "home",
        parentId: "section",
        position: 0,
        html: '<style>.brand{color:red}</style><p class="brand">x</p>',
      },
    ],
    [
      "too_many_tokens",
      "website_insert_html",
      { pageId: "home", parentId: "section", position: 0, html: classes(31) },
    ],
    [
      "breakpoint_not_found",
      "website_set_styles",
      {
        pageId: "home",
        elementId: "heading",
        breakpointId: "nope",
        css: "color: red",
      },
    ],
    [
      "too_many_elements",
      "website_insert_html",
      {
        pageId: "home",
        parentId: "section",
        position: 0,
        html: "<i>x</i>".repeat(401),
      },
    ],
    [
      "too_deep",
      "website_insert_html",
      { pageId: "home", parentId: "section", position: 0, html: nested(31) },
    ],
    [
      "element_not_editable",
      "website_set_attributes",
      {
        pageId: "home",
        elementId: "box",
        set: [{ name: "title", value: "x" }],
      },
    ],
    [
      "element_has_children",
      "website_set_text",
      { pageId: "home", elementId: "para", text: "x" },
    ],
    [
      "element_holds_data",
      "website_delete_element",
      { pageId: "home", elementId: "signup" },
    ],
    [
      "element_holds_code",
      "website_move_element",
      { pageId: "home", elementId: "embed", parentId: "homeBody", position: 0 },
    ],
    [
      "parent_holds_text",
      "website_insert_html",
      { pageId: "home", parentId: "heading", position: 0, html: "<i>x</i>" },
    ],
    ["path_not_allowed", "website_create_page", { name: "x", path: "/s/x" }],
    ["path_taken", "website_create_page", { name: "x", path: "/about" }],
    [
      "change_not_allowed",
      "website_update_page",
      { pageId: "about", title: "x" },
      (db) => {
        const pages = JSON.parse(row(db).pages) as {
          pages: Array<{ id: string; title: string }>;
        };
        pages.pages.find((page) => page.id === "about")!.title =
          "$ws$dataSource$pageVar";
        row(db).pages = JSON.stringify(pages);
      },
    ],
    [
      "operation_refused",
      "website_insert_html",
      { pageId: "home", parentId: "homeBody", position: 99, html: "<p>x</p>" },
    ],
    ["nothing_to_restore", "website_restore_snapshot", {}],
    [
      "draft_changed",
      "website_restore_snapshot",
      {},
      (db) => {
        db.snapshots.set(memoryProjectId, {
          ...(db.snapshots.get(memoryProjectId) ?? {}),
          projectId: memoryProjectId,
          buildId: "build-memory",
          baseVersion: 1,
          baseTransactionId: null,
          agentVersion: 2,
          agentTransactionId: "organizeos-agent:old",
          pendingTransactionIds: [],
          actorUserId,
          clientId: null,
          createdAt: "2026-01-01T00:00:00.000Z",
          pages: row(db).pages,
          instances: row(db).instances,
          props: row(db).props,
          styles: row(db).styles,
          styleSources: row(db).styleSources,
          styleSourceSelections: row(db).styleSourceSelections,
        });
      },
    ],
  ];

  cases.push(
    [
      "token_not_allowed",
      "website_attach_token",
      { pageId: "home", tokenId: "urlToken", elementIds: ["heading"] },
      (db) => withPersonTokens(db),
    ],
    [
      "token_not_detachable",
      "website_attach_token",
      {
        pageId: "home",
        tokenId: "brandToken",
        elementIds: ["section"],
        detach: true,
      },
    ]
  );

  test("every answer's reason is in the contract's list and every detail matches its grammar", async () => {
    const seen = new Set<string>();
    for (const [name, operation, args, prepare] of cases) {
      const { db, write } = setup();
      prepare?.(db);
      const answer = (await write(operation, args)) as {
        ok: boolean;
        reason?: string;
        detail?: string;
      };
      expect(answer.ok, name).toBe(false);
      expect(AGENT_REFUSAL_REASONS, name).toContain(answer.reason);
      if (answer.detail !== undefined) {
        expect(answer.detail, name).toMatch(AGENT_DETAIL_PATTERN);
      }
      expect(name.startsWith(answer.reason!), `${name}: ${answer.reason}`).toBe(
        true
      );
      seen.add(answer.reason!);
    }
    // restore_refused is driven in its own tests above; value_not_saved is
    // never answered (B12) and data_not_allowed cannot come from HTML
    expect(
      AGENT_REFUSAL_REASONS.filter((reason) => seen.has(reason) === false)
    ).toEqual(["data_not_allowed", "value_not_saved", "restore_refused"]);
  });

  test("hostile names are never echoed", async () => {
    const { write } = setup();
    for (const args of [
      { set: [{ name: "on click <b>", value: "x" }] },
      { remove: ["on click <b>"] },
    ]) {
      expect(
        await write("website_set_attributes", {
          pageId: "home",
          elementId: "link",
          ...args,
        })
      ).toEqual({
        ok: false,
        code: "invalid_input",
        reason: "attribute_not_allowed",
      });
    }
    expect(
      await write("website_set_styles", {
        pageId: "home",
        elementId: "heading",
        remove: [`a${"b".repeat(87)}`],
      })
    ).toEqual({
      ok: false,
      code: "invalid_input",
      reason: "style_not_allowed",
    });
  });
});

describe("the memory store answers as PostgREST and the SQL do (review finding 9)", () => {
  test("only null is a missing argument; an invalid actor fails the uuid cast when the row is taken", async () => {
    const { db } = setup();
    const rpc = (args: Record<string, unknown>) =>
      db.client.rpc("organizeos_agent_snapshot_prepare", {
        p_project_id: memoryProjectId,
        p_expected_version: 7,
        p_expected_transaction_id: null,
        p_pending_transaction_id: "organizeos-agent:p",
        p_actor_user_id: actorUserId,
        p_client_id: null,
        ...args,
      });
    expect(await rpc({ p_project_id: "" })).toEqual({
      data: "moved",
      error: null,
    });
    expect(await rpc({ p_project_id: null })).toMatchObject({
      data: null,
      error: { code: "22023" },
    });
    expect(await rpc({ p_actor_user_id: "not-a-uuid" })).toMatchObject({
      data: null,
      error: { code: "22P02" },
    });
    expect(db.snapshots.size).toBe(0);
    expect(await rpc({})).toEqual({ data: "taken", error: null });
  });

  test("a store failure is an error object, which the engine throws (500)", async () => {
    const { db, commits, write } = setup();
    db.fail("rpc:organizeos_agent_snapshot_prepare", {
      code: "08006",
      message: "down",
    });
    await expect(
      write("website_set_text", {
        pageId: "home",
        elementId: "heading",
        text: "x",
      })
    ).rejects.toMatchObject({ code: "08006" });
    expect(commits).toHaveLength(0);
  });
});

describe("website_attach_token (token reuse plan, A1-6, R-A4, Settled 13)", () => {
  const attach = (
    write: ReturnType<typeof setup>["write"],
    elementIds: string[],
    extra: Record<string, unknown> = {}
  ) =>
    write("website_attach_token", {
      pageId: "home",
      tokenId: "brandToken",
      elementIds,
      ...extra,
    });
  const prepares = (db: MemoryDb) =>
    db.calls.filter(
      (call) =>
        call.kind === "rpc" && call.fn === "organizeos_agent_snapshot_prepare"
    ).length;

  test("attaches brand to one element: one commit, one prepare, after its tokens", async () => {
    const { db, commits, write } = setup();
    expect(await attach(write, ["heading"])).toEqual({
      ok: true,
      result: {
        elementIds: ["heading"],
        changedCount: 1,
        version: 8,
        undoAvailable: true,
        externalHosts: [],
      },
    });
    expect(commits).toHaveLength(1);
    expect(prepares(db)).toBe(1);
    expect(selectionOf(db, "heading")).toEqual(["brandToken"]);
  });

  test("attaches before the element's own styles: [..., brandToken, local]", async () => {
    const { db, write } = setup();
    expect(
      await write("website_set_styles", {
        pageId: "home",
        elementId: "heading",
        css: "color: red",
      })
    ).toMatchObject({ ok: true });
    const [local] = selectionOf(db, "heading")!;
    row(db).updatedAt = new Date(db.now()).toISOString();
    expect(await attach(write, ["heading"])).toMatchObject({
      ok: true,
      result: { changedCount: 1 },
    });
    expect(selectionOf(db, "heading")).toEqual(["brandToken", local]);
  });

  test("on a local-first selection it goes before the local source (P8)", async () => {
    const { db, write } = setup();
    withPersonTokens(db);
    setSelection(db, "section", ["sectionLocal", "wideToken"]);
    expect(await attach(write, ["section"])).toMatchObject({ ok: true });
    expect(selectionOf(db, "section")).toEqual([
      "brandToken",
      "sectionLocal",
      "wideToken",
    ]);
  });

  test("attaches brand to fifty elements of a page in one commit", async () => {
    const { db, commits, write } = setup();
    const instances = JSON.parse(row(db).instances) as Instance[];
    const ids = Array.from({ length: 50 }, (_, index) => `fifty${index}`);
    for (const id of ids) {
      instances.push({
        type: "instance",
        id,
        component: "ws:element",
        tag: "div",
        children: [],
      });
    }
    instances
      .find((instance) => instance.id === "homeBody")!
      .children.push(...ids.map((id) => ({ type: "id" as const, value: id })));
    row(db).instances = JSON.stringify(instances);
    expect(await attach(write, ids)).toMatchObject({
      ok: true,
      result: { elementIds: ids, changedCount: 50 },
    });
    expect(commits).toHaveLength(1);
    expect(prepares(db)).toBe(1);
    for (const id of ids) {
      expect(selectionOf(db, id)).toEqual(["brandToken"]);
    }
  });

  test("attaching where every element already wears it commits nothing, takes no snapshot and keeps the version", async () => {
    const { db, commits, write } = setup();
    expect(await attach(write, ["section"])).toEqual({
      ok: true,
      result: {
        elementIds: ["section"],
        changedCount: 0,
        version: 7,
        undoAvailable: false,
        externalHosts: [],
      },
    });
    expect(commits).toHaveLength(0);
    expect(prepares(db)).toBe(0);
    expect(db.snapshots.size).toBe(0);
  });

  test("a mix counts only the elements that changed", async () => {
    const { write } = setup();
    expect(await attach(write, ["section", "heading"])).toMatchObject({
      ok: true,
      result: { changedCount: 1 },
    });
  });

  test("a person's legacy Box is a target (Settled 3)", async () => {
    const { db, write } = setup();
    expect(await attach(write, ["box"])).toMatchObject({
      ok: true,
      result: { changedCount: 1 },
    });
    expect(selectionOf(db, "box")).toEqual(["brandToken"]);
  });

  test("an unknown token, a local source id, or an element on another page answers not_found and commits nothing", async () => {
    const { commits, write } = setup();
    for (const tokenId of ["nope", "sectionLocal"]) {
      expect(
        await write("website_attach_token", {
          pageId: "home",
          tokenId,
          elementIds: ["heading"],
        }),
        tokenId
      ).toEqual({ ok: false, code: "not_found" });
    }
    expect(await attach(write, ["aboutText"])).toEqual({
      ok: false,
      code: "not_found",
    });
    expect(await attach(write, ["nowhere"])).toEqual({
      ok: false,
      code: "not_found",
    });
    expect(commits).toHaveLength(0);
  });

  test("a page's root (with rootVars, R-A4) and :root answer root_style_not_allowed", async () => {
    const { db, commits, write } = setup();
    withPersonTokens(db);
    expect(
      await write("website_attach_token", {
        pageId: "home",
        tokenId: "rootVars",
        elementIds: ["homeBody"],
      })
    ).toEqual({
      ok: false,
      code: "invalid_input",
      reason: "root_style_not_allowed",
    });
    expect(await attach(write, [":root"])).toEqual({
      ok: false,
      code: "invalid_input",
      reason: "root_style_not_allowed",
    });
    expect(commits).toHaveLength(0);
  });

  test("an element that holds data, and one that holds code, answer their reasons", async () => {
    const { write } = setup();
    expect(await attach(write, ["heading", "signup"])).toEqual({
      ok: false,
      code: "invalid_input",
      reason: "element_holds_data",
    });
    expect(await attach(write, ["embed"])).toEqual({
      ok: false,
      code: "invalid_input",
      reason: "element_holds_code",
    });
  });

  test("urlToken answers token_not_allowed naming its id, and nothing is committed", async () => {
    const { db, commits, write } = setup();
    withPersonTokens(db);
    expect(
      await write("website_attach_token", {
        pageId: "home",
        tokenId: "urlToken",
        elementIds: ["heading"],
      })
    ).toEqual({
      ok: false,
      code: "invalid_input",
      reason: "token_not_allowed",
      detail: "urlToken",
    });
    expect(commits).toHaveLength(0);
  });

  test("busy, as every write", async () => {
    const { db, commits, write } = setup();
    db.personSaves();
    expect(await attach(write, ["heading"])).toEqual({
      ok: false,
      code: "busy",
    });
    expect(commits).toHaveLength(0);
  });
});

describe("detach, narrowed (token reuse plan, Detach narrowed, D1 to D4)", () => {
  const detach = (
    write: ReturnType<typeof setup>["write"],
    elementIds: string[],
    tokenId = "brandToken"
  ) =>
    write("website_attach_token", {
      pageId: "home",
      tokenId,
      elementIds,
      detach: true,
    });
  const refusedFor = (elementId: string) => ({
    ok: false,
    code: "invalid_input",
    reason: "token_not_detachable",
    detail: elementId,
  });
  /** An agent insert of <p class="brand">: an element absent from the snapshot. */
  const agentParagraph = async (
    db: MemoryDb,
    write: ReturnType<typeof setup>["write"]
  ) => {
    const answer = await write("website_insert_html", {
      pageId: "home",
      parentId: "homeBody",
      position: "end",
      html: '<p class="brand">Added</p>',
    });
    expect(answer).toMatchObject({ ok: true });
    const [id] = (answer as unknown as { result: { elementIds: string[] } })
      .result.elementIds;
    expect(selectionOf(db, id)).toEqual(["brandToken"]);
    row(db).updatedAt = new Date(db.now()).toISOString();
    return id;
  };
  const detachSelects = (db: MemoryDb) =>
    db.calls.filter(
      (call) =>
        call.kind === "from" &&
        call.table === "OrganizeosAgentSnapshot" &&
        call.columns ===
          "buildId, agentVersion, agentTransactionId, instances, styleSourceSelections"
    ).length;

  test("detach from an element the agent added after the snapshot: allowed", async () => {
    const { db, commits, write } = setup();
    const id = await agentParagraph(db, write);
    expect(await detach(write, [id])).toMatchObject({
      ok: true,
      result: { elementIds: [id], changedCount: 1, version: 9 },
    });
    expect(commits).toHaveLength(2);
    expect(selectionOf(db, id)).toEqual([]);
    expect(detachSelects(db)).toBe(1);
  });

  test("detach from an element present in the snapshot that wore the token then: refused with its id", async () => {
    const { db, commits, write } = setup();
    await agentParagraph(db, write);
    expect(await detach(write, ["section"])).toEqual(refusedFor("section"));
    expect(commits).toHaveLength(1);
    expect(selectionOf(db, "section")).toEqual(["brandToken", "sectionLocal"]);
  });

  test("D2: the agent takes back its own attach on an older element; the twin that wore it before is refused", async () => {
    const { db, write } = setup();
    expect(
      await write("website_attach_token", {
        pageId: "home",
        tokenId: "brandToken",
        elementIds: ["heading"],
      })
    ).toMatchObject({ ok: true, result: { changedCount: 1 } });
    row(db).updatedAt = new Date(db.now()).toISOString();
    expect(await detach(write, ["heading"])).toMatchObject({
      ok: true,
      result: { changedCount: 1 },
    });
    expect(selectionOf(db, "heading")).toEqual([]);
    expect(await detach(write, ["section"])).toEqual(refusedFor("section"));
  });

  test("after a person saved, every element is refused", async () => {
    const { db, write } = setup();
    const id = await agentParagraph(db, write);
    db.personSaves();
    db.advance(AGENT_BUSY_WINDOW_MS);
    expect(await detach(write, [id])).toEqual(refusedFor(id));
    expect(await detach(write, ["heading"])).toEqual(refusedFor("heading"));
  });

  test("with no snapshot row every element is refused, even one that wears nothing (D4: before the no-op)", async () => {
    const { db, commits, write } = setup();
    expect(await detach(write, ["para"])).toEqual(refusedFor("para"));
    expect(await detach(write, ["section"])).toEqual(refusedFor("section"));
    expect(commits).toHaveLength(0);
    expect(db.snapshots.size).toBe(0);
  });

  test("with a spent row every element is refused", async () => {
    const { db, write } = setup();
    const id = await agentParagraph(db, write);
    expect(await write("website_restore_snapshot", {})).toMatchObject({
      ok: true,
    });
    row(db).updatedAt = new Date(db.now()).toISOString();
    expect(await detach(write, ["heading"])).toEqual(refusedFor("heading"));
    expect(id).toBeDefined();
  });

  test("a mixed call is refused whole, naming the first element that does not qualify", async () => {
    const { db, commits, write } = setup();
    const id = await agentParagraph(db, write);
    expect(await detach(write, [id, "section", "heading"])).toEqual(
      refusedFor("section")
    );
    expect(commits).toHaveLength(1);
    expect(selectionOf(db, id)).toEqual(["brandToken"]);
  });

  test("D4: not-found, root, data and code answer before the qualification", async () => {
    const { write } = setup();
    expect(await detach(write, ["nowhere"])).toEqual({
      ok: false,
      code: "not_found",
    });
    expect(await detach(write, ["homeBody"])).toMatchObject({
      reason: "root_style_not_allowed",
    });
    expect(await detach(write, ["signup"])).toMatchObject({
      reason: "element_holds_data",
    });
    expect(await detach(write, ["embed"])).toMatchObject({
      reason: "element_holds_code",
    });
  });

  test("detaching where no element wears the token commits nothing (Settled 13)", async () => {
    const { db, commits, write } = setup();
    await agentParagraph(db, write);
    const version = row(db).version;
    expect(await detach(write, ["heading"])).toMatchObject({
      ok: true,
      result: { changedCount: 0, version },
    });
    expect(commits).toHaveLength(1);
    expect(row(db).version).toBe(version);
  });

  test("attach on a snapshot element is still allowed", async () => {
    const { db, write } = setup();
    await agentParagraph(db, write);
    expect(
      await write("website_attach_token", {
        pageId: "home",
        tokenId: "brandToken",
        elementIds: ["para"],
      })
    ).toMatchObject({ ok: true, result: { changedCount: 1 } });
  });

  test("detaching urlToken is accepted: detach is always allowed (from a copy the agent made)", async () => {
    const { db, write } = setup();
    withPersonTokens(db);
    setSelection(db, "heading", ["urlToken"]);
    const copy = await write("website_duplicate_element", {
      pageId: "home",
      elementId: "heading",
    });
    expect(copy).toMatchObject({ ok: true });
    const { elementId } = (copy as unknown as { result: { elementId: string } })
      .result;
    row(db).updatedAt = new Date(db.now()).toISOString();
    expect(await detach(write, [elementId], "urlToken")).toMatchObject({
      ok: true,
      result: { changedCount: 1 },
    });
    expect(selectionOf(db, elementId)).toEqual([]);
    expect(await detach(write, ["heading"], "urlToken")).toEqual(
      refusedFor("heading")
    );
  });

  test("a detach on an element wearing the token twice is refused (P8)", async () => {
    const { db, commits, write } = setup();
    const id = await agentParagraph(db, write);
    setSelection(db, id, ["brandToken", "brandToken"]);
    expect(await detach(write, [id])).toEqual({
      ok: false,
      code: "invalid_input",
      reason: "change_not_allowed",
      detail: "styleSourceSelections",
    });
    expect(commits).toHaveLength(1);
  });

  test("D1: a lost settle followed by a detach on the agent's element is allowed", async () => {
    const { db, write } = setup();
    db.fail("rpc:organizeos_agent_snapshot_settle", { code: "08006" }, 3);
    const id = await agentParagraph(db, write);
    expect(db.snapshots.get(memoryProjectId)?.agentVersion).toBe(null);
    expect(await detach(write, [id])).toMatchObject({
      ok: true,
      result: { changedCount: 1 },
    });
  });

  test("D1: a row for another build is refused", async () => {
    const { db, write } = setup();
    const id = await agentParagraph(db, write);
    db.snapshots.get(memoryProjectId)!.buildId = "build-other";
    // past the busy window, which would otherwise answer first
    db.advance(AGENT_BUSY_WINDOW_MS);
    expect(await detach(write, [id])).toEqual(refusedFor(id));
  });

  test("D1: a row whose instances do not parse qualifies nothing", async () => {
    const { db, write } = setup();
    const id = await agentParagraph(db, write);
    db.snapshots.get(memoryProjectId)!.instances = "not json";
    expect(await detach(write, [id])).toEqual(refusedFor(id));
  });

  test("D1: a first attempt lost to a moved build re-reads the row on the second", async () => {
    const { db, deps, write } = setup();
    const id = await agentParagraph(db, write);
    const commit = deps.commit;
    let calls = 0;
    deps.commit = async (args) => {
      calls += 1;
      if (calls === 1) {
        // a parallel agent write lands first and settles
        const build = row(db);
        build.version += 1;
        build.lastTransactionId = "organizeos-agent:parallel";
        build.updatedAt = new Date(db.now()).toISOString();
        const snapshot = db.snapshots.get(memoryProjectId)!;
        snapshot.agentVersion = build.version;
        snapshot.agentTransactionId = build.lastTransactionId;
        throw new TRPCError({ code: "CONFLICT", message: "moved" });
      }
      return commit(args);
    };
    expect(await detach(write, [id])).toMatchObject({
      ok: true,
      result: { changedCount: 1, version: 10 },
    });
    expect(calls).toBe(2);
    expect(detachSelects(db)).toBe(2);
  });

  test("an attach reads nothing new", async () => {
    const { db, write } = setup();
    await agentParagraph(db, write);
    expect(
      await write("website_attach_token", {
        pageId: "home",
        tokenId: "brandToken",
        elementIds: ["heading"],
      })
    ).toMatchObject({ ok: true });
    expect(detachSelects(db)).toBe(0);
  });
});

describe("the image fix on website_set_styles (token reuse plan, A1-6, P2, P3)", () => {
  const styles = (
    write: ReturnType<typeof setup>["write"],
    css: string,
    extra: Record<string, unknown> = {}
  ) =>
    write("website_set_styles", {
      pageId: "home",
      elementId: "image",
      css,
      ...extra,
    });
  const imageStyles = (db: MemoryDb) => {
    const sources = new Set(selectionOf(db, "image") ?? []);
    return [...parseStyles(row(db).styles).values()]
      .filter((style) => sources.has(style.styleSourceId))
      .map((style) => ({
        property: style.property,
        breakpointId: style.breakpointId,
        state: style.state,
        value: style.value,
      }));
  };
  const fit = { type: "keyword", value: "fit-content" };
  const changedCount = (answer: unknown) =>
    (answer as { result: { changedCount: number } }).result.changedCount;

  test("height on the Image commits the height and width: fit-content, changedCount 2", async () => {
    const { db, commits, write } = setup();
    const answer = await styles(write, "height: 46px");
    expect(answer).toMatchObject({ ok: true });
    expect(changedCount(answer)).toBe(2);
    expect(commits).toHaveLength(1);
    expect(imageStyles(db)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ property: "height", breakpointId: "base" }),
        {
          property: "width",
          breakpointId: "base",
          state: undefined,
          value: fit,
        },
      ])
    );
  });

  test("at bp767 and :hover both land there", async () => {
    const { db, write } = setup();
    expect(
      changedCount(
        await styles(write, "height: 46px", {
          breakpointId: "bp767",
          state: ":hover",
        })
      )
    ).toBe(2);
    expect(
      imageStyles(db).filter((style) => style.property === "width")
    ).toEqual([
      { property: "width", breakpointId: "bp767", state: ":hover", value: fit },
    ]);
  });

  test("block-size triggers; min-height and max-height do not (P3)", async () => {
    {
      const { write } = setup();
      expect(changedCount(await styles(write, "block-size: 46px"))).toBe(2);
    }
    for (const css of ["min-height: 46px", "max-height: 46px"]) {
      const { db, write } = setup();
      expect(changedCount(await styles(write, css)), css).toBe(1);
      expect(
        imageStyles(db).some((style) => style.property === "width"),
        css
      ).toBe(false);
    }
  });

  test("a width, inline size, object fit or aspect ratio in the same call: no fix", async () => {
    for (const css of [
      "height: 46px; width: 50%",
      "height: 46px; inline-size: 50%",
      "height: 46px; object-fit: cover",
      "height: 46px; aspect-ratio: 1",
    ]) {
      const { db, write } = setup();
      expect(changedCount(await styles(write, css)), css).toBe(2);
      expect(
        imageStyles(db).filter((style) => style.property === "width").length,
        css
      ).toBe(css.includes("width") ? 1 : 0);
      expect(
        imageStyles(db).some(
          (style) => JSON.stringify(style.value) === JSON.stringify(fit)
        ),
        css
      ).toBe(false);
    }
  });

  test("a local width at another breakpoint: no fix", async () => {
    const { db, write } = setup();
    expect(
      await styles(write, "width: 100px", { breakpointId: "bp479" })
    ).toMatchObject({ ok: true });
    row(db).updatedAt = new Date(db.now()).toISOString();
    expect(changedCount(await styles(write, "height: 46px"))).toBe(1);
  });

  test("a token it wears with inline-size, or with object-fit: no fix", async () => {
    for (const token of ["wideToken", "cropToken"]) {
      const { db, write } = setup();
      withPersonTokens(db);
      setSelection(db, "image", [token]);
      expect(changedCount(await styles(write, "height: 46px")), token).toBe(1);
    }
  });

  test("remove, and a non-Image: no fix", async () => {
    {
      const { db, write } = setup();
      expect(changedCount(await styles(write, "height: 46px"))).toBe(2);
      row(db).updatedAt = new Date(db.now()).toISOString();
      expect(
        await write("website_set_styles", {
          pageId: "home",
          elementId: "image",
          remove: ["height"],
        })
      ).toMatchObject({ ok: true, result: { changedCount: 1 } });
    }
    {
      const { db, write } = setup();
      const answer = await write("website_set_styles", {
        pageId: "home",
        elementId: "heading",
        css: "height: 46px",
      });
      expect(changedCount(answer)).toBe(1);
      expect(
        [...parseStyles(row(db).styles).values()].some(
          (style) => style.property === "width"
        )
      ).toBe(false);
    }
  });
});

describe("code review follow-ups (token reuse plan, A-1)", () => {
  const detach = (
    write: ReturnType<typeof setup>["write"],
    elementIds: string[]
  ) =>
    write("website_attach_token", {
      pageId: "home",
      tokenId: "brandToken",
      elementIds,
      detach: true,
    });
  const refusedFor = (elementId: string) => ({
    ok: false,
    code: "invalid_input",
    reason: "token_not_detachable",
    detail: elementId,
  });
  /** An agent insert, so the snapshot is live; returns the new element's id. */
  const agentParagraph = async (
    db: MemoryDb,
    write: ReturnType<typeof setup>["write"]
  ) => {
    const answer = await write("website_insert_html", {
      pageId: "home",
      parentId: "homeBody",
      position: "end",
      html: '<p class="brand">Added</p>',
    });
    expect(answer).toMatchObject({ ok: true });
    row(db).updatedAt = new Date(db.now()).toISOString();
    return (answer as unknown as { result: { elementIds: string[] } }).result
      .elementIds[0];
  };
  const styles = (
    write: ReturnType<typeof setup>["write"],
    css: string,
    extra: Record<string, unknown> = {}
  ) =>
    write("website_set_styles", {
      pageId: "home",
      elementId: "image",
      css,
      ...extra,
    });
  const fitContentAt = (db: MemoryDb) => {
    const sources = new Set(selectionOf(db, "image") ?? []);
    return [...parseStyles(row(db).styles).values()]
      .filter(
        (style) =>
          sources.has(style.styleSourceId) &&
          style.property === "width" &&
          JSON.stringify(style.value) ===
            JSON.stringify({ type: "keyword", value: "fit-content" })
      )
      .map((style) => style.breakpointId)
      .sort();
  };
  const changedCount = (answer: unknown) =>
    (answer as { result: { changedCount: number } }).result.changedCount;
  const next = (db: MemoryDb) => {
    row(db).updatedAt = new Date(db.now()).toISOString();
  };

  describe("item 1: the fix does not block itself across breakpoints", () => {
    test("a height at bp767, then one at the base: both get the fix", async () => {
      const { db, write } = setup();
      expect(
        changedCount(
          await styles(write, "height: 40px", { breakpointId: "bp767" })
        )
      ).toBe(2);
      next(db);
      expect(changedCount(await styles(write, "height: 60px"))).toBe(2);
      expect(fitContentAt(db)).toEqual(["base", "bp767"]);
    });

    test("a height at the base, then one at bp767: both get the fix", async () => {
      const { db, write } = setup();
      expect(changedCount(await styles(write, "height: 60px"))).toBe(2);
      next(db);
      expect(
        changedCount(
          await styles(write, "height: 40px", { breakpointId: "bp767" })
        )
      ).toBe(2);
      expect(fitContentAt(db)).toEqual(["base", "bp767"]);
    });

    test("a person's width in the local source still blocks", async () => {
      const { db, write } = setup();
      expect(
        await styles(write, "width: 20px", { breakpointId: "bp479" })
      ).toMatchObject({ ok: true });
      next(db);
      expect(changedCount(await styles(write, "height: 60px"))).toBe(1);
      expect(fitContentAt(db)).toEqual([]);
    });
  });

  describe("item 3: height auto is no trigger", () => {
    test("on website_set_styles", async () => {
      const { db, write } = setup();
      expect(changedCount(await styles(write, "height: auto"))).toBe(1);
      expect(fitContentAt(db)).toEqual([]);
    });

    test("on insert", async () => {
      const { db, write } = setup();
      const answer = await write("website_insert_html", {
        pageId: "home",
        parentId: "homeBody",
        position: "end",
        html: '<img src="asset:img1" alt="" style="height:auto">',
      });
      expect(answer).toMatchObject({ ok: true });
      expect(
        [...parseStyles(row(db).styles).values()].some(
          (style) => style.property === "width"
        )
      ).toBe(false);
    });
  });

  describe("item 4: a later crop takes the fix off", () => {
    test("height, then object-fit in a later call: no fit-content width, and changedCount counts the removal", async () => {
      const { db, write } = setup();
      expect(changedCount(await styles(write, "height: 320px"))).toBe(2);
      next(db);
      const answer = await styles(write, "object-fit: cover");
      expect(answer).toMatchObject({ ok: true });
      expect(changedCount(answer)).toBe(2);
      expect(fitContentAt(db)).toEqual([]);
      const props = [...parseStyles(row(db).styles).values()]
        .filter((style) =>
          new Set(selectionOf(db, "image")).has(style.styleSourceId)
        )
        .map((style) => style.property)
        .sort();
      expect(props).toEqual(["height", "objectFit"]);
    });

    test("aspect-ratio takes it off too", async () => {
      const { db, write } = setup();
      await styles(write, "height: 320px");
      next(db);
      expect(changedCount(await styles(write, "aspect-ratio: 1"))).toBe(2);
      expect(fitContentAt(db)).toEqual([]);
    });

    test("only at that breakpoint and state, and not when the call writes a width", async () => {
      const { db, write } = setup();
      await styles(write, "height: 320px");
      next(db);
      expect(
        changedCount(
          await styles(write, "object-fit: cover", { breakpointId: "bp767" })
        )
      ).toBe(1);
      expect(fitContentAt(db)).toEqual(["base"]);
      next(db);
      expect(
        changedCount(await styles(write, "object-fit: cover; width: 50%"))
      ).toBe(2);
      expect(fitContentAt(db)).toEqual([]);
    });
  });

  describe("item 2: a malformed detach basis qualifies nothing", () => {
    const shapes: Array<
      [string, "instances" | "styleSourceSelections", string]
    > = [
      ["instances []", "instances", "[]"],
      ["selections []", "styleSourceSelections", "[]"],
      ["selections [{}]", "styleSourceSelections", "[{}]"],
      [
        "a selection record with no values",
        "styleSourceSelections",
        '[{"instanceId":"section"}]',
      ],
    ];
    test.each(shapes)(
      "%s: a person's token stays on section",
      async (_name, column, text) => {
        const { db, commits, write } = setup();
        await agentParagraph(db, write);
        db.snapshots.get(memoryProjectId)![column] = text;
        expect(await detach(write, ["section"])).toEqual(refusedFor("section"));
        expect(commits).toHaveLength(1);
        expect(selectionOf(db, "section")).toEqual([
          "brandToken",
          "sectionLocal",
        ]);
      }
    );

    test("instances []: even the agent's own element is refused (the home root guard)", async () => {
      const { db, write } = setup();
      const id = await agentParagraph(db, write);
      db.snapshots.get(memoryProjectId)!.instances = "[]";
      expect(await detach(write, [id])).toEqual(refusedFor(id));
    });

    test("selections []: an element the agent added still qualifies by clause one", async () => {
      const { db, write } = setup();
      const id = await agentParagraph(db, write);
      db.snapshots.get(memoryProjectId)!.styleSourceSelections = "[]";
      expect(await detach(write, [id])).toMatchObject({
        ok: true,
        result: { changedCount: 1 },
      });
    });
  });

  describe("item 5: a row ahead of the loaded build", () => {
    /** Every listed load is followed by another agent write that settles. */
    const parallelAfterLoads = (
      db: MemoryDb,
      deps: AgentWriteDeps,
      loads: number
    ) => {
      const load = deps.loadAgentBuild;
      let count = 0;
      deps.loadAgentBuild = async (ctx, organizationId) => {
        const loaded = await load(ctx, organizationId);
        count += 1;
        if (count <= loads) {
          const build = row(db);
          build.version += 1;
          build.lastTransactionId = `organizeos-agent:parallel-${count}`;
          const snapshot = db.snapshots.get(memoryProjectId)!;
          snapshot.agentVersion = build.version;
          snapshot.agentTransactionId = build.lastTransactionId;
        }
        return loaded;
      };
    };

    test("the attempt is retried, and the second reads the row live", async () => {
      const { db, deps, write } = setup();
      const id = await agentParagraph(db, write);
      db.advance(AGENT_BUSY_WINDOW_MS);
      parallelAfterLoads(db, deps, 1);
      expect(await detach(write, [id])).toMatchObject({
        ok: true,
        result: { changedCount: 1, version: 10 },
      });
    });

    test("ahead on both attempts: refused, nothing committed", async () => {
      const { db, deps, commits, write } = setup();
      const id = await agentParagraph(db, write);
      db.advance(AGENT_BUSY_WINDOW_MS);
      parallelAfterLoads(db, deps, 2);
      expect(await detach(write, [id])).toEqual(refusedFor(id));
      expect(commits).toHaveLength(1);
    });
  });

  test("item 6: the write path's own token table, by name", async () => {
    const { db, write } = setup();
    withPersonTokens(db);
    const sources = JSON.parse(row(db).styleSources) as unknown[];
    sources.push(
      { type: "token", id: "dupA", name: "dup" },
      { type: "token", id: "dupB", name: "dup" }
    );
    row(db).styleSources = JSON.stringify(sources);
    const answer = await write("website_insert_html", {
      pageId: "home",
      parentId: "homeBody",
      position: "end",
      html: '<p class="remote dup brand wide nowhere">x</p><img class="wide" src="asset:img1" alt="" style="height:46px">',
    });
    expect(answer).toMatchObject({
      ok: true,
      result: {
        attachedTokenCount: 3,
        droppedClassCount: 3,
        droppedClassNames: ["remote", "dup", "nowhere"],
      },
    });
    const [paragraph, image] = (
      answer as unknown as { result: { elementIds: string[] } }
    ).result.elementIds;
    expect(selectionOf(db, paragraph)).toEqual(["brandToken", "wideToken"]);
    // wide sets an image's inline size: no width: fit-content is added
    const imageSources = new Set(selectionOf(db, image));
    expect(imageSources.has("wideToken")).toBe(true);
    expect(
      [...parseStyles(row(db).styles).values()].some(
        (style) =>
          imageSources.has(style.styleSourceId) && style.property === "width"
      )
    ).toBe(false);
  });
});
