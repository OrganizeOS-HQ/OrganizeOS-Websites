// OrganizeOS fork: the agent's snapshot store, OrganizeOS's
// "OrganizeosAgentSnapshot" table and its two functions (OrganizeOS migration
// 20270125100000_website_agent_snapshot.sql; spec 13.5 and 13.11; plan
// amendment B3). Prepare runs right before every agent commit and decides, in
// the database, whether the snapshot is kept or retaken; settle records the
// commit afterwards and heals one whose settle was lost. The fork never
// copies content into the table and never deletes it; it reads the row, and
// after a successful restore marks it spent (markSnapshotSpent), which writes
// only the agent pair and the pending ids. A store error throws; an answer of
// the wrong shape throws.
import type { AppContext } from "@webstudio-is/trpc-interface/index.server";
import {
  parseInstanceData,
  parseStyleSourceSelections,
} from "@webstudio-is/project-build/persistence";
import {
  instances as instancesSchema,
  styleSourceSelections as styleSourceSelectionsSchema,
  type Instances,
  type StyleSourceSelections,
} from "@webstudio-is/sdk";
import type { AgentSnapshotContent } from "./organizeos-agent-payload.server";

type Answer = PromiseLike<{ data: unknown; error: unknown }>;

/** The calls made here; the table and functions are not in the fork's typed schema. */
export type AgentSnapshotClient = {
  rpc: (fn: string, args: Record<string, unknown>) => Answer;
  from: (table: string) => {
    select: (columns: string) => {
      eq: (column: string, value: unknown) => { maybeSingle: () => Answer };
    };
    update: (values: Record<string, unknown>) => {
      eq: (
        column: string,
        value: unknown
      ) => {
        eq: (
          column: string,
          value: unknown
        ) => { eq: (column: string, value: unknown) => Answer };
      };
    };
  };
};

export const snapshotClientOf = (ctx: AppContext): AgentSnapshotClient =>
  ctx.postgrest.client as unknown as AgentSnapshotClient;

export const SNAPSHOT_TABLE = "OrganizeosAgentSnapshot";
export const SNAPSHOT_KEY_COLUMNS =
  "buildId, baseVersion, agentVersion, agentTransactionId, createdAt";
export const SNAPSHOT_AGENT_ID_COLUMNS =
  "buildId, agentTransactionId, pendingTransactionIds";
export const SNAPSHOT_DETACH_COLUMNS =
  "buildId, agentVersion, agentTransactionId, instances, styleSourceSelections";
export const SNAPSHOT_CONTENT_COLUMNS = `${SNAPSHOT_KEY_COLUMNS}, pages, instances, props, styles, styleSources, styleSourceSelections`;

export type AgentSnapshotKeys = {
  buildId: string;
  baseVersion: number;
  agentVersion: number | null;
  agentTransactionId: string | null;
  createdAt: string;
};

export type AgentPrepareAnswer = "moved" | "kept" | "taken";

const unexpected = (what: string) =>
  new Error(`organizeos-agent snapshot: unexpected ${what}`);

const isInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value);

const keysOf = (row: Record<string, unknown>): AgentSnapshotKeys => {
  if (
    typeof row.buildId !== "string" ||
    isInteger(row.baseVersion) === false ||
    (row.agentVersion !== null && isInteger(row.agentVersion) === false) ||
    (row.agentTransactionId !== null &&
      typeof row.agentTransactionId !== "string") ||
    typeof row.createdAt !== "string"
  ) {
    throw unexpected("row");
  }
  return {
    buildId: row.buildId,
    baseVersion: row.baseVersion as number,
    agentVersion: row.agentVersion as number | null,
    agentTransactionId: row.agentTransactionId as string | null,
    createdAt: row.createdAt,
  };
};

const selectRow = async (
  client: AgentSnapshotClient,
  projectId: string,
  columns: string
) => {
  const answer = await client
    .from(SNAPSHOT_TABLE)
    .select(columns)
    .eq("projectId", projectId)
    .maybeSingle();
  if (answer.error) {
    throw answer.error;
  }
  if (answer.data === null) {
    return;
  }
  if (typeof answer.data !== "object") {
    throw unexpected("row");
  }
  return answer.data as Record<string, unknown>;
};

export const readSnapshotKeys = async (
  client: AgentSnapshotClient,
  projectId: string
): Promise<AgentSnapshotKeys | undefined> => {
  const row = await selectRow(client, projectId, SNAPSHOT_KEY_COLUMNS);
  return row === undefined ? undefined : keysOf(row);
};

export const readSnapshotContent = async (
  client: AgentSnapshotClient,
  projectId: string
): Promise<(AgentSnapshotKeys & AgentSnapshotContent) | undefined> => {
  const row = await selectRow(client, projectId, SNAPSHOT_CONTENT_COLUMNS);
  if (row === undefined) {
    return;
  }
  const content = {} as AgentSnapshotContent;
  for (const column of [
    "pages",
    "instances",
    "props",
    "styles",
    "styleSources",
    "styleSourceSelections",
  ] as const) {
    const value = row[column];
    if (typeof value !== "string") {
      throw unexpected("row");
    }
    content[column] = value;
  }
  return { ...keysOf(row), ...content };
};

/** Right before an agent commit, with the pair the write was computed on. */
export const prepareSnapshot = async (
  client: AgentSnapshotClient,
  args: {
    projectId: string;
    expectedVersion: number;
    expectedTransactionId: string | null;
    pendingTransactionId: string;
    actorUserId: string;
    clientId: string | null;
  }
): Promise<AgentPrepareAnswer> => {
  const answer = await client.rpc("organizeos_agent_snapshot_prepare", {
    p_project_id: args.projectId,
    p_expected_version: args.expectedVersion,
    p_expected_transaction_id: args.expectedTransactionId,
    p_pending_transaction_id: args.pendingTransactionId,
    p_actor_user_id: args.actorUserId,
    p_client_id: args.clientId,
  });
  if (answer.error) {
    throw answer.error;
  }
  if (
    answer.data !== "moved" &&
    answer.data !== "kept" &&
    answer.data !== "taken"
  ) {
    throw unexpected("prepare answer");
  }
  return answer.data;
};

/** Whether the snapshot matches the build, recording a commit not yet settled. */
export const settleSnapshot = async (
  client: AgentSnapshotClient,
  projectId: string
): Promise<boolean> => {
  const answer = await client.rpc("organizeos_agent_snapshot_settle", {
    p_project_id: projectId,
  });
  if (answer.error) {
    throw answer.error;
  }
  if (typeof answer.data !== "boolean") {
    throw unexpected("settle answer");
  }
  return answer.data;
};

export type AgentSnapshotAgentIds = {
  buildId: string;
  agentTransactionId: string | null;
  pendingTransactionIds: string[];
};

/** The transaction ids the agent committed or was about to commit with. */
export const readSnapshotAgentIds = async (
  client: AgentSnapshotClient,
  projectId: string
): Promise<AgentSnapshotAgentIds | undefined> => {
  const row = await selectRow(client, projectId, SNAPSHOT_AGENT_ID_COLUMNS);
  if (row === undefined) {
    return;
  }
  if (
    typeof row.buildId !== "string" ||
    (row.agentTransactionId !== null &&
      typeof row.agentTransactionId !== "string") ||
    Array.isArray(row.pendingTransactionIds) === false ||
    row.pendingTransactionIds.some((id: unknown) => typeof id !== "string")
  ) {
    throw unexpected("row");
  }
  return {
    buildId: row.buildId,
    agentTransactionId: row.agentTransactionId as string | null,
    pendingTransactionIds: row.pendingTransactionIds as string[],
  };
};

/**
 * After a successful restore: the row is spent. Its agent pair goes back to
 * null, which settle already reads as "no undo" (the build sits at least two
 * versions past the base, so settle cannot pair it again), and the restore's
 * own transaction id becomes its one pending id, so the busy check knows the
 * restore as the agent's save. The next prepare retakes the row. Only while
 * the row still holds the agent pair the restore undid, so a row a parallel
 * write retook stays as it is.
 */
export const markSnapshotSpent = async (
  client: AgentSnapshotClient,
  args: {
    projectId: string;
    agentVersion: number;
    agentTransactionId: string;
    restoreTransactionId: string;
  }
): Promise<void> => {
  const answer = await client
    .from(SNAPSHOT_TABLE)
    .update({
      agentVersion: null,
      agentTransactionId: null,
      pendingTransactionIds: [args.restoreTransactionId],
    })
    .eq("projectId", args.projectId)
    .eq("agentVersion", args.agentVersion)
    .eq("agentTransactionId", args.agentTransactionId);
  if (answer.error) {
    throw answer.error;
  }
};

/**
 * What a detach is judged against (token reuse plan, "Detach, narrowed" and
 * its review D1): the agent pair and the instances and selections the draft
 * had when a person last changed it.
 */
export type AgentSnapshotDetachBasis = {
  buildId: string;
  agentVersion: number | null;
  agentTransactionId: string | null;
  instances: Instances;
  styleSourceSelections: StyleSourceSelections;
};

/**
 * One select of the row for a detach. Undefined when there is no row, or
 * when a column does not parse with the parsers the restore uses or fails
 * the schemas it checks them with (a record with no values, an instance with
 * no id): then no element qualifies. A store error throws, as every read here.
 */
export const readSnapshotDetachBasis = async (
  client: AgentSnapshotClient,
  projectId: string
): Promise<AgentSnapshotDetachBasis | undefined> => {
  const row = await selectRow(client, projectId, SNAPSHOT_DETACH_COLUMNS);
  if (
    row === undefined ||
    typeof row.buildId !== "string" ||
    (row.agentVersion !== null && isInteger(row.agentVersion) === false) ||
    (row.agentTransactionId !== null &&
      typeof row.agentTransactionId !== "string") ||
    typeof row.instances !== "string" ||
    typeof row.styleSourceSelections !== "string"
  ) {
    return;
  }
  let instances: Instances;
  let styleSourceSelections: StyleSourceSelections;
  try {
    instances = parseInstanceData(row.instances);
    styleSourceSelections = parseStyleSourceSelections(
      row.styleSourceSelections
    );
  } catch {
    return;
  }
  if (
    instancesSchema.safeParse(instances).success === false ||
    styleSourceSelectionsSchema.safeParse(styleSourceSelections).success ===
      false
  ) {
    return;
  }
  return {
    buildId: row.buildId,
    agentVersion: row.agentVersion as number | null,
    agentTransactionId: row.agentTransactionId as string | null,
    instances,
    styleSourceSelections,
  };
};
