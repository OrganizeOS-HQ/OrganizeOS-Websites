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
  savedByAgent,
  savedRecently,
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
  const build = (ms: number, lastTransactionId: string | null) => ({
    buildId: "b",
    updatedAt: at(ms),
    lastTransactionId,
  });
  const ids = (
    agentTransactionId: string | null,
    pendingTransactionIds: string[] = [],
    buildId = "b"
  ) => ({ buildId, agentTransactionId, pendingTransactionIds });

  test("saved by a person inside the window is busy; outside it is not", () => {
    expect(isBusy(build(119_999, "tx"), now, undefined)).toBe(true);
    expect(isBusy(build(120_000, "tx"), now, undefined)).toBe(false);
    expect(isBusy(build(1000, null), now, undefined)).toBe(true);
  });

  test("an agent commit the snapshot row recorded, settled or pending, is not busy", () => {
    const id = "organizeos-agent:abc";
    expect(isBusy(build(1000, id), now, ids(id))).toBe(false);
    expect(
      isBusy(build(1000, id), now, ids(null, ["organizeos-agent:x", id]))
    ).toBe(false);
  });

  test("the prefix alone proves nothing: a forged id, no row, or another build's row is busy", () => {
    const forged = "organizeos-agent:forged";
    expect(isBusy(build(5000, forged), now, undefined)).toBe(true);
    expect(isBusy(build(5000, forged), now, ids("organizeos-agent:real"))).toBe(
      true
    );
    expect(isBusy(build(5000, forged), now, ids(forged, [], "other"))).toBe(
      true
    );
    // a recorded id without the prefix is not the agent's either
    expect(isBusy(build(5000, "tx"), now, ids("tx"))).toBe(true);
    expect(savedByAgent(build(5000, forged), ids(forged))).toBe(true);
  });

  test("an update time that does not parse, or one in the future, counts as recent", () => {
    expect(savedRecently({ updatedAt: "nope" }, now)).toBe(true);
    expect(savedRecently({ updatedAt: at(-60_000) }, now)).toBe(true);
    expect(savedRecently({ updatedAt: at(120_000) }, now)).toBe(false);
  });
});
