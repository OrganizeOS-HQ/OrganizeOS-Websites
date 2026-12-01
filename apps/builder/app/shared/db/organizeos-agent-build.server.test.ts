import { describe, expect, test } from "vitest";
import type { BuilderState } from "@webstudio-is/project-build/state";
import type { Instance } from "@webstudio-is/sdk";
import {
  createMemoryDb,
  fixtureAssets,
  fixtureBuildRow,
  memoryOrganizationId,
  memoryProjectId,
  otherOrganizationId,
  otherProjectId,
} from "./__fixtures__/organizeos-agent-memory-db";
import {
  AGENT_BUILD_COLUMNS,
  isBusy,
  isOnPage,
  loadAgentBuild,
  pageOfInstance,
  parentOf,
} from "./organizeos-agent-build.server";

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
  const assetCalls: string[] = [];
  const load = (organizationId = memoryOrganizationId) =>
    loadAgentBuild(db.ctx, organizationId, async (projectId) => {
      assetCalls.push(projectId);
      return fixtureAssets(projectId);
    });
  return { db, load, assetCalls };
};

describe("loadAgentBuild", () => {
  test("loads the derived project's development build and assets from one row, with explicit columns", async () => {
    const { db, load, assetCalls } = setup();
    db.devBuild().lastTransactionId = "organizeos-agent:last";
    const loaded = await load();
    expect(loaded.ok).toBe(true);
    const agent = (loaded as Extract<typeof loaded, { ok: true }>).value;
    expect(agent).toMatchObject({
      projectId: memoryProjectId,
      buildId: "build-memory",
      version: 7,
      lastTransactionId: "organizeos-agent:last",
      updatedAt: "2026-11-30T00:00:00.000Z",
    });
    expect(agent.build.version).toBe(7);
    expect(agent.state.instances?.get("heading")).toMatchObject({ tag: "h2" });
    expect(agent.state.pages?.pages.get("about")?.path).toBe("/about");
    expect([...agent.imageAssetIds]).toEqual(["img1"]);
    expect(agent.state.assets?.has("font1")).toBe(true);
    expect(assetCalls).toEqual([memoryProjectId]);

    const buildReads = db.calls.filter(
      (call) => call.kind === "from" && call.table === "Build"
    );
    // one read of the build row, never select("*") on the database
    expect(buildReads).toEqual([
      {
        kind: "from",
        table: "Build",
        action: "select",
        columns: AGENT_BUILD_COLUMNS,
      },
    ]);
    expect(AGENT_BUILD_COLUMNS).not.toContain("*");
    expect(AGENT_BUILD_COLUMNS).toContain("lastTransactionId");
    expect(
      db.calls.filter(
        (call) => call.kind === "from" && call.table === "Project"
      )
    ).toEqual([
      {
        kind: "from",
        table: "Project",
        action: "select",
        columns: "id, isDeleted",
      },
    ]);
  });

  test("the page and form migrations of upstream's parser apply to the row read", async () => {
    const { db, load } = setup();
    const instances = JSON.parse(db.devBuild().instances) as Instance[];
    instances.find((instance) => instance.id === "resourceForm")!.component =
      "NativeForm";
    db.devBuild().instances = JSON.stringify(instances);
    const loaded = await load();
    expect(
      loaded.ok && loaded.value.state.instances?.get("resourceForm")?.component
    ).toBe("ResourceForm");
  });

  test("a missing or deleted project answers not_found", async () => {
    const { db, load } = setup();
    expect(await load("org-none")).toEqual({ ok: false, code: "not_found" });
    db.projects.get(memoryProjectId)!.isDeleted = true;
    expect(await load()).toEqual({ ok: false, code: "not_found" });
  });

  test("a project without a development build answers not_found", async () => {
    const { db, load } = setup();
    db.devBuild().deployment = "{}";
    expect(await load()).toEqual({ ok: false, code: "not_found" });
  });

  test("another organization's id derives another project", async () => {
    const { load } = setup();
    const loaded = await load(otherOrganizationId);
    expect(loaded.ok && loaded.value.projectId).toBe(otherProjectId);
    expect(loaded.ok && loaded.value.state.instances?.has("heading")).toBe(
      false
    );
    expect(
      loaded.ok && loaded.value.state.instances?.has("other-heading")
    ).toBe(true);
  });

  test("assets of another project are never counted", async () => {
    const { db } = setup();
    const loaded = await loadAgentBuild(
      db.ctx,
      memoryOrganizationId,
      async () => fixtureAssets(otherProjectId)
    );
    expect(loaded.ok && [...loaded.value.imageAssetIds]).toEqual([]);
  });

  test("a store error is thrown, not answered", async () => {
    const { db, load } = setup();
    db.fail("Build:select", new Error("down"));
    await expect(load()).rejects.toThrow("down");
  });
});

const state = (instances: Instance[], roots: Record<string, string>) =>
  ({
    instances: new Map(instances.map((instance) => [instance.id, instance])),
    pages: {
      homePageId: "home",
      pages: new Map(
        Object.entries(roots).map(([id, rootInstanceId]) => [
          id,
          { id, rootInstanceId },
        ])
      ),
    },
  }) as unknown as BuilderState;

const node = (id: string, children: string[] = []): Instance => ({
  type: "instance",
  id,
  component: "ws:element",
  tag: "div",
  children: children.map((value) => ({ type: "id", value })),
});

describe("pages and parents", () => {
  test("pageOfInstance finds the page by its root and never falls back to the home page", () => {
    const built = state(
      [
        node("homeRoot", ["a"]),
        node("a", ["b"]),
        node("b"),
        node("aboutRoot", ["c"]),
        node("c"),
        node("orphan"),
        node("loop1", ["loop2"]),
        node("loop2", ["loop1"]),
      ],
      { home: "homeRoot", about: "aboutRoot" }
    );
    expect(pageOfInstance(built, "b")).toBe("home");
    expect(pageOfInstance(built, "c")).toBe("about");
    expect(pageOfInstance(built, "homeRoot")).toBe("home");
    expect(pageOfInstance(built, "orphan")).toBeUndefined();
    expect(pageOfInstance(built, "loop1")).toBeUndefined();
    expect(pageOfInstance(built, "missing")).toBeUndefined();
    expect(isOnPage(built, "home", "b")).toBe(true);
    expect(isOnPage(built, "about", "b")).toBe(false);
    expect(isOnPage(built, "nope", "b")).toBe(false);
    expect(parentOf(built, "b")).toEqual({ id: "a", index: 0 });
    expect(parentOf(built, "homeRoot")).toBeUndefined();
  });
});

describe("isBusy", () => {
  const now = Date.parse("2026-12-01T12:00:00.000Z");
  const at = (ms: number) => new Date(now - ms).toISOString();

  test("saved by a browser inside the window is busy; outside it is not", () => {
    expect(
      isBusy({ updatedAt: at(119_999), lastTransactionId: "tx" }, now)
    ).toBe(true);
    expect(
      isBusy({ updatedAt: at(120_000), lastTransactionId: "tx" }, now)
    ).toBe(false);
  });

  test("saved by the agent is not busy; a null transaction id inside the window is", () => {
    expect(
      isBusy(
        { updatedAt: at(1000), lastTransactionId: "organizeos-agent:abc" },
        now
      )
    ).toBe(false);
    expect(isBusy({ updatedAt: at(1000), lastTransactionId: null }, now)).toBe(
      true
    );
  });

  test("an update time that does not parse, or one in the future, counts as recent", () => {
    expect(isBusy({ updatedAt: "nope", lastTransactionId: "tx" }, now)).toBe(
      true
    );
    expect(
      isBusy({ updatedAt: at(-60_000), lastTransactionId: "tx" }, now)
    ).toBe(true);
  });
});
