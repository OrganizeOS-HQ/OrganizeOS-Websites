// The agent route end to end with nothing of the engine mocked: the real
// action, schemas, loader (with upstream's real asset loader), runtime,
// filters, save check and commit, over the in-memory store. Only the
// PostgREST client is replaced. This is what keeps the route's schemas and the
// engine's planners from drifting apart unseen (review finding 8c, 8d).
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { parseInstanceData } from "@webstudio-is/project-build/persistence";

const holder = vi.hoisted(() => {
  Object.assign(process.env, {
    ORGANIZEOS_AGENT_TOKEN: "agent-secret",
    POSTGREST_URL: "https://postgrest.test",
    POSTGREST_API_KEY: "postgrest-key",
  });
  return { client: undefined as unknown };
});

vi.mock("@webstudio-is/postgrest/index.server", () => ({
  createClient: () => holder.client,
}));

import { action } from "~/routes/internal.organizeos-agent";
import {
  createMemoryDb,
  fixtureBuildRow,
  memoryOrganizationId,
  memoryProjectId,
  type MemoryDb,
} from "./__fixtures__/organizeos-agent-memory-db";

const actorUserId = "8f14e45f-ceea-467f-a8f5-1f1f2d1f0b4e";
let db: MemoryDb;

beforeEach(() => {
  db = createMemoryDb();
  db.addProject(
    fixtureBuildRow({ projectId: memoryProjectId, buildId: "build-memory" })
  );
  holder.client = db.client;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

const call = async (operation: string, args: unknown) => {
  const response = await action({
    request: new Request("https://builder.test/internal/organizeos-agent", {
      method: "POST",
      headers: {
        Authorization: "agent-secret",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        organizationId: memoryOrganizationId,
        actorUserId,
        clientId: "mcp-client",
        operation,
        args,
      }),
    }),
    params: {},
    context: {},
  } as never);
  return { status: response.status, body: await response.json() };
};

const ok = (result: Record<string, unknown> = {}) => ({
  status: 200,
  body: { ok: true, result: expect.objectContaining(result) },
});

describe("each write tool through the real route and engine", () => {
  test.each([
    [
      "website_create_page",
      { name: "Team", path: "/team", description: "Us" },
      {},
    ],
    [
      "website_update_page",
      { pageId: "about", name: "About us" },
      { pageId: "about" },
    ],
    [
      "website_insert_html",
      {
        pageId: "home",
        parentId: "homeBody",
        position: "end",
        html: '<section><h2>New</h2><a href="https://news.example">x</a></section>',
      },
      { externalHosts: ["news.example"] },
    ],
    [
      "website_set_text",
      { pageId: "home", elementId: "heading", text: "Hi" },
      { elementId: "heading" },
    ],
    [
      "website_set_attributes",
      {
        pageId: "home",
        elementId: "link",
        set: [{ name: "title", value: "t" }],
      },
      { elementId: "link" },
    ],
    [
      "website_set_styles",
      {
        pageId: "home",
        elementId: "heading",
        state: ":hover",
        css: "color: red",
      },
      { elementId: "heading", changedCount: 1 },
    ],
    [
      "website_move_element",
      {
        pageId: "home",
        elementId: "heading",
        parentId: "homeBody",
        position: 0,
      },
      { elementId: "heading" },
    ],
    ["website_duplicate_element", { pageId: "home", elementId: "heading" }, {}],
    [
      "website_delete_element",
      { pageId: "home", elementId: "para" },
      { removedCount: 2 },
    ],
  ] as const)(
    "%s commits with an agent transaction id",
    async (operation, args, result) => {
      expect(await call(operation, args)).toEqual(
        ok({ ...result, version: 8, undoAvailable: true })
      );
      expect(db.devBuild().version).toBe(8);
      expect(db.devBuild().lastTransactionId).toMatch(
        /^organizeos-agent:[0-9a-f-]{36}$/
      );
      expect(db.snapshots.get(memoryProjectId)).toMatchObject({
        clientId: "mcp-client",
        actorUserId,
        agentVersion: 8,
      });
    }
  );

  test("website_restore_snapshot undoes the write", async () => {
    await call("website_set_text", {
      pageId: "home",
      elementId: "heading",
      text: "Hi",
    });
    expect(await call("website_undo_status", {})).toEqual(
      ok({ undoAvailable: true })
    );
    expect(await call("website_restore_snapshot", {})).toEqual(
      ok({ version: 9, undoAvailable: false, externalHosts: [] })
    );
    expect(
      parseInstanceData(db.devBuild().instances).get("heading")?.children
    ).toEqual([{ type: "text", value: "Welcome" }]);
    expect(await call("website_undo_status", {})).toEqual(
      ok({ undoAvailable: false, takenAt: null })
    );
  });

  test("an image's asset is found by upstream's real asset loader", async () => {
    expect(
      await call("website_set_attributes", {
        pageId: "home",
        elementId: "image",
        set: [{ name: "src", value: "asset:img1" }],
      })
    ).toEqual(ok({ elementId: "image" }));
    expect(
      db.calls.some(
        (item) => item.kind === "from" && item.table === "AssetFolder"
      )
    ).toBe(true);
    // the font asset is no image
    expect(
      await call("website_set_attributes", {
        pageId: "home",
        elementId: "image",
        set: [{ name: "src", value: "asset:font1" }],
      })
    ).toEqual({
      status: 200,
      body: { ok: false, code: "invalid_input", reason: "image_not_found" },
    });
  });

  test("a refusal and a busy answer come back in the failure shape", async () => {
    expect(
      await call("website_insert_html", {
        pageId: "home",
        parentId: "section",
        position: 0,
        html: "<script>x</script>",
      })
    ).toEqual({
      status: 200,
      body: {
        ok: false,
        code: "invalid_input",
        reason: "tag_not_allowed",
        detail: "script",
      },
    });
    db.devBuild().updatedAt = new Date().toISOString();
    db.devBuild().lastTransactionId = "organizeos-agent:forged";
    expect(
      await call("website_set_text", {
        pageId: "home",
        elementId: "heading",
        text: "x",
      })
    ).toEqual({ status: 200, body: { ok: false, code: "busy" } });
  });
});

describe("website_attach_token through the real route (token reuse plan, A1-5)", () => {
  const args = (extra: Record<string, unknown> = {}) => ({
    pageId: "home",
    tokenId: "brandToken",
    elementIds: ["heading"],
    ...extra,
  });

  test("a valid body reaches the write and commits", async () => {
    expect(await call("website_attach_token", args())).toEqual(
      ok({
        elementIds: ["heading"],
        changedCount: 1,
        version: 8,
        undoAvailable: true,
        externalHosts: [],
      })
    );
    expect(db.devBuild().lastTransactionId).toMatch(/^organizeos-agent:/);
  });

  test("detach: false is an attach", async () => {
    expect(await call("website_attach_token", args({ detach: false }))).toEqual(
      ok({ changedCount: 1 })
    );
  });

  test.each([
    ["an unknown key", args({ position: "before-local" })],
    ["an empty list", args({ elementIds: [] })],
    [
      "51 ids",
      args({
        elementIds: Array.from({ length: 51 }, (_, index) => `e${index}`),
      }),
    ],
    ["a repeated id", args({ elementIds: ["heading", "heading"] })],
    ['detach: "yes"', args({ detach: "yes" })],
    ["a missing tokenId", { pageId: "home", elementIds: ["heading"] }],
  ])(
    "%s answers 400 invalid_input and commits nothing",
    async (_name, body) => {
      const version = db.devBuild().version;
      expect(await call("website_attach_token", body)).toEqual({
        status: 400,
        body: { ok: false, code: "invalid_input" },
      });
      expect(db.devBuild().version).toBe(version);
    }
  );

  test("50 ids pass the schema", async () => {
    const elementIds = Array.from({ length: 50 }, (_, index) => `e${index}`);
    expect(await call("website_attach_token", args({ elementIds }))).toEqual({
      status: 200,
      body: { ok: false, code: "not_found" },
    });
  });
});

describe("the reads through the real route", () => {
  test("structure, element and design answer from the organization's build", async () => {
    expect(
      await call("website_read_structure", { pageId: "home", limit: 2 })
    ).toEqual(ok({ rootId: "homeBody", nextCursor: "2" }));
    expect(
      await call("website_read_element", { pageId: "home", elementId: "link" })
    ).toEqual(ok({ element: expect.objectContaining({ tag: "a" }) }));
    expect(await call("website_read_design", {})).toEqual(
      ok({ fonts: expect.objectContaining({ uploaded: ["Inter"] }) })
    );
  });
});
