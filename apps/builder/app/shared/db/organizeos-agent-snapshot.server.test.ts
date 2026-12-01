import { describe, expect, test } from "vitest";
import {
  clearSnapshot,
  prepareSnapshot,
  readSnapshotContent,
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
      for (const method of ["select", "delete", "eq"]) {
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
    await clearSnapshot(client, "p", 8, "organizeos-agent:x");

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
          { method: "delete", args: [] },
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
      (client: AgentSnapshotClient) => clearSnapshot(client, "p", 1, "t"),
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
    const { client } = makeClient([
      { data: { ...contentRow, props: null }, error: null },
    ]);
    await expect(readSnapshotContent(client, "p")).rejects.toThrow();
  });
});
