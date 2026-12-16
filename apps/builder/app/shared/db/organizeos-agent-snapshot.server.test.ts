import { describe, expect, test } from "vitest";
import {
  markSnapshotSpent,
  prepareSnapshot,
  readSnapshotAgentIds,
  readSnapshotContent,
  readSnapshotDetachBasis,
  readSnapshotKeys,
  settleSnapshot,
  type AgentSnapshotClient,
} from "./organizeos-agent-snapshot.server";

type Call = { method: string; args: unknown[] };
type Answer = { data: unknown; error: unknown };

// Records every chain call; each query or rpc gets the next answer.
const makeClient = (answers: Answer[]) => {
  const queries: Array<{ table?: string; fn?: string; calls: Call[] }> = [];
  const next = async () => answers.shift() ?? { data: null, error: null };
  const client = {
    rpc: (fn: string, args: Record<string, unknown>) => {
      queries.push({ fn, calls: [{ method: "rpc", args: [args] }] });
      return next();
    },
    from: (table: string) => {
      const query = { table, calls: [] as Call[] };
      queries.push(query);
      const chain: Record<string, unknown> = {};
      for (const method of ["select", "update", "eq"]) {
        chain[method] = (...args: unknown[]) => {
          query.calls.push({ method, args });
          return chain;
        };
      }
      chain.maybeSingle = () => {
        query.calls.push({ method: "maybeSingle", args: [] });
        return next();
      };
      chain.then = (
        onFulfilled: (value: Answer) => unknown,
        onRejected: (reason: unknown) => unknown
      ) => next().then(onFulfilled, onRejected);
      return chain;
    },
  };
  return { client: client as unknown as AgentSnapshotClient, queries };
};

const keysRow = {
  buildId: "b",
  baseVersion: 7,
  agentVersion: 8,
  agentTransactionId: "organizeos-agent:x",
  createdAt: "2026-12-01T00:00:00.000Z",
};

const contentRow = {
  ...keysRow,
  pages: "{}",
  instances: "[]",
  props: "[]",
  styles: "[]",
  styleSources: "[]",
  styleSourceSelections: "[]",
};

describe("the store's calls", () => {
  test("each call uses the function or table, the explicit columns and the filters of E2a", async () => {
    const { client, queries } = makeClient([
      { data: keysRow, error: null },
      { data: contentRow, error: null },
      { data: "taken", error: null },
      { data: true, error: null },
      {
        data: {
          buildId: "b",
          agentTransactionId: null,
          pendingTransactionIds: ["organizeos-agent:y"],
        },
        error: null,
      },
      { data: null, error: null },
    ]);
    expect(await readSnapshotKeys(client, "p")).toEqual(keysRow);
    expect(await readSnapshotContent(client, "p")).toEqual(contentRow);
    expect(
      await prepareSnapshot(client, {
        projectId: "p",
        expectedVersion: 7,
        expectedTransactionId: null,
        pendingTransactionId: "organizeos-agent:y",
        actorUserId: "u",
        clientId: null,
      })
    ).toBe("taken");
    expect(await settleSnapshot(client, "p")).toBe(true);
    expect(await readSnapshotAgentIds(client, "p")).toEqual({
      buildId: "b",
      agentTransactionId: null,
      pendingTransactionIds: ["organizeos-agent:y"],
    });
    await markSnapshotSpent(client, {
      projectId: "p",
      agentVersion: 8,
      agentTransactionId: "organizeos-agent:x",
      restoreTransactionId: "organizeos-agent:r",
    });

    expect(queries).toEqual([
      {
        table: "OrganizeosAgentSnapshot",
        calls: [
          {
            method: "select",
            args: [
              "buildId, baseVersion, agentVersion, agentTransactionId, createdAt",
            ],
          },
          { method: "eq", args: ["projectId", "p"] },
          { method: "maybeSingle", args: [] },
        ],
      },
      {
        table: "OrganizeosAgentSnapshot",
        calls: [
          {
            method: "select",
            args: [
              "buildId, baseVersion, agentVersion, agentTransactionId, createdAt, pages, instances, props, styles, styleSources, styleSourceSelections",
            ],
          },
          { method: "eq", args: ["projectId", "p"] },
          { method: "maybeSingle", args: [] },
        ],
      },
      {
        fn: "organizeos_agent_snapshot_prepare",
        calls: [
          {
            method: "rpc",
            args: [
              {
                p_project_id: "p",
                p_expected_version: 7,
                p_expected_transaction_id: null,
                p_pending_transaction_id: "organizeos-agent:y",
                p_actor_user_id: "u",
                p_client_id: null,
              },
            ],
          },
        ],
      },
      {
        fn: "organizeos_agent_snapshot_settle",
        calls: [{ method: "rpc", args: [{ p_project_id: "p" }] }],
      },
      {
        table: "OrganizeosAgentSnapshot",
        calls: [
          {
            method: "select",
            args: ["buildId, agentTransactionId, pendingTransactionIds"],
          },
          { method: "eq", args: ["projectId", "p"] },
          { method: "maybeSingle", args: [] },
        ],
      },
      {
        table: "OrganizeosAgentSnapshot",
        calls: [
          {
            method: "update",
            args: [
              {
                agentVersion: null,
                agentTransactionId: null,
                pendingTransactionIds: ["organizeos-agent:r"],
              },
            ],
          },
          { method: "eq", args: ["projectId", "p"] },
          { method: "eq", args: ["agentVersion", 8] },
          { method: "eq", args: ["agentTransactionId", "organizeos-agent:x"] },
        ],
      },
    ]);
  });

  test("no row reads as undefined", async () => {
    const { client } = makeClient([
      { data: null, error: null },
      { data: null, error: null },
    ]);
    expect(await readSnapshotKeys(client, "p")).toBeUndefined();
    expect(await readSnapshotContent(client, "p")).toBeUndefined();
  });

  test.each(["moved", "kept", "taken"])("prepare answers %s", async (data) => {
    const { client } = makeClient([{ data, error: null }]);
    expect(
      await prepareSnapshot(client, {
        projectId: "p",
        expectedVersion: 1,
        expectedTransactionId: "t",
        pendingTransactionId: "organizeos-agent:y",
        actorUserId: "u",
        clientId: "c",
      })
    ).toBe(data);
  });
});

describe("errors", () => {
  test("a store error is thrown, not answered", async () => {
    const error = new Error("down");
    for (const run of [
      (client: AgentSnapshotClient) => readSnapshotKeys(client, "p"),
      (client: AgentSnapshotClient) => readSnapshotContent(client, "p"),
      (client: AgentSnapshotClient) => settleSnapshot(client, "p"),
      (client: AgentSnapshotClient) => readSnapshotAgentIds(client, "p"),
      (client: AgentSnapshotClient) =>
        markSnapshotSpent(client, {
          projectId: "p",
          agentVersion: 1,
          agentTransactionId: "t",
          restoreTransactionId: "r",
        }),
      (client: AgentSnapshotClient) =>
        prepareSnapshot(client, {
          projectId: "p",
          expectedVersion: 1,
          expectedTransactionId: null,
          pendingTransactionId: "organizeos-agent:y",
          actorUserId: "u",
          clientId: null,
        }),
    ]) {
      const { client } = makeClient([{ data: null, error }]);
      await expect(run(client)).rejects.toBe(error);
    }
  });

  test("an answer of the wrong shape throws", async () => {
    for (const data of ["yes", 1, null]) {
      const { client } = makeClient([{ data, error: null }]);
      await expect(settleSnapshot(client, "p")).rejects.toThrow();
    }
    for (const data of ["other", true, null]) {
      const { client } = makeClient([{ data, error: null }]);
      await expect(
        prepareSnapshot(client, {
          projectId: "p",
          expectedVersion: 1,
          expectedTransactionId: null,
          pendingTransactionId: "organizeos-agent:y",
          actorUserId: "u",
          clientId: null,
        })
      ).rejects.toThrow();
    }
    for (const row of [
      { ...keysRow, baseVersion: "7" },
      { ...keysRow, agentTransactionId: 1 },
      "row",
    ]) {
      const { client } = makeClient([{ data: row, error: null }]);
      await expect(readSnapshotKeys(client, "p")).rejects.toThrow();
    }
    for (const row of [
      { buildId: "b", agentTransactionId: null, pendingTransactionIds: "x" },
      { buildId: "b", agentTransactionId: null, pendingTransactionIds: [1] },
      { buildId: 1, agentTransactionId: null, pendingTransactionIds: [] },
    ]) {
      const { client } = makeClient([{ data: row, error: null }]);
      await expect(readSnapshotAgentIds(client, "p")).rejects.toThrow();
    }
    const { client } = makeClient([
      { data: { ...contentRow, props: null }, error: null },
    ]);
    await expect(readSnapshotContent(client, "p")).rejects.toThrow();
  });
});

describe("the detach basis (token reuse plan, D1)", () => {
  const detachRow = {
    buildId: "b",
    agentVersion: 8,
    agentTransactionId: "organizeos-agent:x",
    instances: JSON.stringify([
      {
        type: "instance",
        id: "a",
        component: "ws:element",
        tag: "div",
        children: [],
      },
    ]),
    styleSourceSelections: JSON.stringify([{ instanceId: "a", values: ["t"] }]),
  };

  test("one select of the five columns by project, parsed as the restore parses them", async () => {
    const { client, queries } = makeClient([{ data: detachRow, error: null }]);
    const basis = await readSnapshotDetachBasis(client, "p");
    expect(queries).toEqual([
      {
        table: "OrganizeosAgentSnapshot",
        calls: [
          {
            method: "select",
            args: [
              "buildId, agentVersion, agentTransactionId, instances, styleSourceSelections",
            ],
          },
          { method: "eq", args: ["projectId", "p"] },
          { method: "maybeSingle", args: [] },
        ],
      },
    ]);
    expect(basis?.buildId).toBe("b");
    expect(basis?.agentVersion).toBe(8);
    expect([...basis!.instances.keys()]).toEqual(["a"]);
    expect(basis!.styleSourceSelections.get("a")?.values).toEqual(["t"]);
  });

  test("no row, or a column that does not parse, is undefined: nothing qualifies", async () => {
    for (const data of [
      null,
      { ...detachRow, instances: "not json" },
      { ...detachRow, styleSourceSelections: "{" },
      { ...detachRow, instances: 7 },
      { ...detachRow, agentVersion: "8" },
    ]) {
      const { client } = makeClient([{ data, error: null }]);
      expect(await readSnapshotDetachBasis(client, "p")).toBeUndefined();
    }
  });

  test("a store error throws", async () => {
    const { client } = makeClient([{ data: null, error: { code: "08006" } }]);
    await expect(readSnapshotDetachBasis(client, "p")).rejects.toMatchObject({
      code: "08006",
    });
  });
});

describe("the detach basis's malformed shapes (code review item 2)", () => {
  const live = {
    buildId: "b",
    agentVersion: 8,
    agentTransactionId: "organizeos-agent:x",
    instances: JSON.stringify([
      {
        type: "instance",
        id: "a",
        component: "ws:element",
        tag: "div",
        children: [],
      },
    ]),
    styleSourceSelections: JSON.stringify([{ instanceId: "a", values: ["t"] }]),
  };
  const read = async (row: Record<string, unknown>) => {
    const { client } = makeClient([{ data: row, error: null }]);
    return readSnapshotDetachBasis(client, "p");
  };

  test("a selection record with no values, or an empty record, fails the restore's schema: undefined", async () => {
    expect(
      await read({ ...live, styleSourceSelections: "[{}]" })
    ).toBeUndefined();
    expect(
      await read({
        ...live,
        styleSourceSelections: '[{"instanceId":"a"}]',
      })
    ).toBeUndefined();
    expect(await read({ ...live, instances: "[{}]" })).toBeUndefined();
  });

  test("empty lists pass the schemas; the write path's guards judge them", async () => {
    expect((await read({ ...live, instances: "[]" }))?.instances.size).toBe(0);
    expect(
      (await read({ ...live, styleSourceSelections: "[]" }))
        ?.styleSourceSelections.size
    ).toBe(0);
  });
});
