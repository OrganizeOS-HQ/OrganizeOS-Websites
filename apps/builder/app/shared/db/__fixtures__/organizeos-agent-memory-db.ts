// An in-memory stand-in for the PostgREST client the agent's engine uses, so
// the write tests run the real loader, the real save check
// (checkBuildTransactions) and the real commit (commitBuildTransactions and
// upstream's patch core) against a build held here. It answers only the query
// chains those make; anything else throws, so a new query shows up as a
// failing test rather than a silent answer. The two snapshot functions mirror
// OrganizeOS migration 20270125100000_website_agent_snapshot.sql statement by
// statement.
import type { AppContext } from "@webstudio-is/trpc-interface/index.server";
import type { Asset, AssetFolder } from "@webstudio-is/sdk";
import {
  parsePages,
  serializePages,
} from "@webstudio-is/project-build/persistence";
import { deriveProjectId } from "../provision.server";
import buildJson from "./organizeos-agent-build.json";

export const memoryOrganizationId = "org-memory";
export const memoryProjectId = deriveProjectId(memoryOrganizationId);
export const otherOrganizationId = "org-other";
export const otherProjectId = deriveProjectId(otherOrganizationId);

export type BuildRow = {
  id: string;
  projectId: string;
  version: number;
  lastTransactionId: string | null;
  createdAt: string;
  updatedAt: string;
  deployment: string | null;
  pages: string;
  projectSettings: string | null;
  breakpoints: string;
  styles: string;
  styleSources: string;
  styleSourceSelections: string;
  props: string;
  dataSources: string;
  resources: string;
  instances: string;
  marketplaceProduct: string;
  isCleaned: boolean | null;
  publishStatus: string;
};

export type SnapshotRow = {
  projectId: string;
  buildId: string;
  baseVersion: number;
  baseTransactionId: string | null;
  agentVersion: number | null;
  agentTransactionId: string | null;
  pendingTransactionIds: string[];
  actorUserId: string;
  clientId: string | null;
  createdAt: string;
  pages: string;
  instances: string;
  props: string;
  styles: string;
  styleSources: string;
  styleSourceSelections: string;
};

export const SNAPSHOT_CONTENT_COLUMNS = [
  "pages",
  "instances",
  "props",
  "styles",
  "styleSources",
  "styleSourceSelections",
] as const;

/** The fixture build as its row would be stored, for any project. */
export const fixtureBuildRow = ({
  projectId,
  buildId,
  idPrefix = "",
}: {
  projectId: string;
  buildId: string;
  /** Prefixes every page and instance id, so two projects hold different ids. */
  idPrefix?: string;
}): BuildRow => {
  const json = structuredClone(buildJson);
  if (idPrefix !== "") {
    // page and instance ids, wherever the build names them
    const id = (value: string) =>
      value === ":root" ? value : `${idPrefix}${value}`;
    for (const page of json.pages.pages) {
      page.id = id(page.id);
      page.rootInstanceId = id(page.rootInstanceId);
    }
    json.pages.homePageId = id(json.pages.homePageId);
    for (const folder of json.pages.folders) {
      folder.children = folder.children.map((child) =>
        child === "news" ? child : id(child)
      );
    }
    for (const instance of json.instances) {
      instance.id = id(instance.id);
      for (const child of instance.children) {
        if (child.type === "id") {
          child.value = id(child.value);
        }
      }
    }
    for (const prop of json.props) {
      prop.instanceId = id(prop.instanceId);
    }
    for (const selection of json.styleSourceSelections) {
      selection.instanceId = id(selection.instanceId);
    }
    for (const dataSource of json.dataSources) {
      dataSource.scopeInstanceId = id(dataSource.scopeInstanceId);
    }
  }
  return {
    id: buildId,
    projectId,
    version: json.version,
    lastTransactionId: null,
    createdAt: json.createdAt,
    updatedAt: json.updatedAt,
    deployment: null,
    pages: serializePages(parsePages(JSON.stringify(json.pages))),
    projectSettings: null,
    breakpoints: JSON.stringify(json.breakpoints),
    styles: JSON.stringify(json.styles),
    styleSources: JSON.stringify(json.styleSources),
    styleSourceSelections: JSON.stringify(json.styleSourceSelections),
    props: JSON.stringify(json.props),
    dataSources: JSON.stringify(json.dataSources),
    resources: JSON.stringify(json.resources),
    instances: JSON.stringify(json.instances),
    marketplaceProduct: "{}",
    isCleaned: null,
    publishStatus: "PENDING",
  };
};

/** The fixture's assets, as AgentAssetLoader returns them. */
export const fixtureAssets = (
  projectId: string
): { assets: Asset[]; assetFolders: AssetFolder[] } => ({
  assets: buildJson.assets.map((asset) => ({ ...asset, projectId })) as Asset[],
  assetFolders: buildJson.assetFolders.map((folder) => ({
    ...folder,
    projectId,
  })),
});

type Filter = { column: string; op: "eq" | "is" | "in"; value: unknown };
type Answer = { data: unknown; error: unknown; count?: number | null };

export type MemoryCall =
  | { kind: "from"; table: string; action: string; columns?: string }
  | { kind: "rpc"; fn: string; args: Record<string, unknown> };

export const createMemoryDb = () => {
  const projects = new Map<string, { id: string; isDeleted: boolean }>();
  const builds = new Map<string, BuildRow>();
  const snapshots = new Map<string, SnapshotRow>();
  const calls: MemoryCall[] = [];
  /**
   * Answers { data: null, error } on the next calls whose key matches, as
   * PostgREST answers a failed query or function, once per time.
   */
  const failures: Array<{ key: string; error: unknown; times: number }> = [];
  let clock = Date.parse("2026-12-01T12:00:00.000Z");

  const failureFor = (key: string): Answer | undefined => {
    const failure = failures.find((item) => item.key === key && item.times > 0);
    if (failure !== undefined) {
      failure.times -= 1;
      return { data: null, error: failure.error };
    }
  };

  /** A database error as PostgREST returns it. */
  const sqlError = (code: string, message: string) => ({
    code,
    message,
    details: null,
    hint: null,
  });

  const devBuildOf = (projectId: string) =>
    [...builds.values()].find(
      (row) => row.projectId === projectId && row.deployment === null
    );

  const matches = (
    table: string,
    row: Record<string, unknown>,
    filters: Filter[]
  ) =>
    filters.every((filter) => {
      if (filter.column.includes(".")) {
        return true; // a join filter (file.status): the stored assets are uploaded
      }
      // the asset query selects id as assetId
      const column =
        table === "Asset" && filter.column === "id" ? "assetId" : filter.column;
      const value = row[column];
      if (filter.op === "in") {
        return (filter.value as unknown[]).includes(value);
      }
      return value === filter.value;
    });

  const project = (row: Record<string, unknown>, columns: string) => {
    if (columns.trim() === "*") {
      return { ...row };
    }
    const result: Record<string, unknown> = {};
    for (const column of columns.split(",").map((item) => item.trim())) {
      if (Object.hasOwn(row, column) === false) {
        throw new Error(`memory db: unknown column ${column}`);
      }
      result[column] = row[column];
    }
    return result;
  };

  const assetRows = (projectId: string) =>
    fixtureAssets(projectId).assets.map((asset) => ({
      assetId: asset.id,
      projectId,
      filename: null,
      description: asset.description ?? null,
      folderId: null,
      file: {
        name: asset.name,
        format: asset.format,
        description: null,
        size: asset.size,
        createdAt: asset.createdAt,
        updatedAt: asset.createdAt,
        meta: JSON.stringify(asset.meta),
        status: "UPLOADED",
      },
    }));

  const tableRows = (table: string): Array<Record<string, unknown>> => {
    if (table === "Project") {
      return [...projects.values()];
    }
    if (table === "Build") {
      return [...builds.values()];
    }
    if (table === "OrganizeosAgentSnapshot") {
      return [...snapshots.values()];
    }
    if (table === "Asset") {
      return [...projects.keys()].flatMap(assetRows);
    }
    if (table === "AssetFolder") {
      return [...projects.keys()].flatMap(
        (projectId) =>
          fixtureAssets(projectId).assetFolders.map((folder) => ({
            parentId: null,
            ...folder,
          })) as Array<Record<string, unknown>>
      );
    }
    throw new Error(`memory db: unknown table ${table}`);
  };

  const from = (table: string) => {
    let action: "select" | "update" | "delete" = "select";
    let columns = "*";
    let values: Record<string, unknown> = {};
    const filters: Filter[] = [];
    const run = (): Answer => {
      calls.push({ kind: "from", table, action, columns });
      const failed = failureFor(`${table}:${action}`);
      if (failed !== undefined) {
        return failed;
      }
      const rows = tableRows(table).filter((row) =>
        matches(table, row, filters)
      );
      if (action === "select") {
        return {
          data: rows.map((row) =>
            table === "Asset" ? row : project(row, columns)
          ),
          error: null,
        };
      }
      if (action === "delete") {
        if (table !== "OrganizeosAgentSnapshot") {
          throw new Error(`memory db: delete from ${table}`);
        }
        for (const row of rows) {
          snapshots.delete(row.projectId as string);
        }
        return { data: null, error: null, count: rows.length };
      }
      if (table !== "Build" && table !== "OrganizeosAgentSnapshot") {
        throw new Error(`memory db: update of ${table}`);
      }
      // A save stamps the build with the database's own clock, never the
      // machine's: a commit sends `new Date()`, which would make the busy
      // window depend on the day the tests run.
      const stamped =
        table === "Build" &&
        typeof (values as Record<string, unknown>).updatedAt === "string"
          ? { ...values, updatedAt: new Date(clock).toISOString() }
          : values;
      for (const row of rows) {
        Object.assign(row, stamped);
      }
      return { data: null, error: null, count: rows.length };
    };
    const one = (allowNone: boolean): Answer => {
      const answer = run();
      if (answer.error) {
        return answer;
      }
      const rows = answer.data as unknown[];
      if (rows.length === 1) {
        return { data: rows[0], error: null };
      }
      if (rows.length === 0 && allowNone) {
        return { data: null, error: null };
      }
      return {
        data: null,
        error: Object.assign(new Error("memory db: row count"), {
          code: "PGRST116",
        }),
      };
    };
    const chain = {
      select: (selected = "*") => {
        columns = selected;
        return chain;
      },
      update: (next: Record<string, unknown>) => {
        action = "update";
        values = next;
        return chain;
      },
      delete: () => {
        action = "delete";
        return chain;
      },
      eq: (column: string, value: unknown) => {
        filters.push({ column, op: "eq", value });
        return chain;
      },
      is: (column: string, value: unknown) => {
        filters.push({ column, op: "is", value });
        return chain;
      },
      in: (column: string, value: unknown[]) => {
        filters.push({ column, op: "in", value });
        return chain;
      },
      match: (record: Record<string, unknown>) => {
        for (const [column, value] of Object.entries(record)) {
          filters.push({ column, op: "eq", value });
        }
        return chain;
      },
      order: () => chain,
      limit: () => chain,
      maybeSingle: async () => one(true),
      single: async () => one(false),
      then: (
        onFulfilled: (answer: Answer) => unknown,
        onRejected?: (reason: unknown) => unknown
      ) => {
        try {
          return Promise.resolve(run()).then(onFulfilled, onRejected);
        } catch (error) {
          return Promise.reject(error).then(onFulfilled, onRejected);
        }
      },
    };
    return chain;
  };

  // organizeos_agent_snapshot_settle, statement by statement
  const settle = (projectId: string | null): boolean => {
    if (projectId === null) {
      return false;
    }
    const build = devBuildOf(projectId);
    if (build === undefined) {
      return false;
    }
    const row = snapshots.get(projectId);
    if (row === undefined || row.buildId !== build.id) {
      return false;
    }
    if (
      row.agentVersion !== null &&
      row.agentVersion === build.version &&
      row.agentTransactionId === build.lastTransactionId
    ) {
      return true;
    }
    if (
      build.lastTransactionId !== null &&
      build.version === (row.agentVersion ?? row.baseVersion) + 1 &&
      row.pendingTransactionIds.includes(build.lastTransactionId)
    ) {
      row.agentVersion = build.version;
      row.agentTransactionId = build.lastTransactionId;
      row.pendingTransactionIds = [];
      return true;
    }
    return false;
  };

  // organizeos_agent_snapshot_prepare, statement by statement
  const isMissing = (value: unknown) => value === null || value === undefined;
  const prepare = (args: Record<string, unknown>): Answer => {
    const projectId = args.p_project_id as string;
    const pending = args.p_pending_transaction_id as string;
    // only null is missing in SQL; an empty string is a value
    if (
      isMissing(projectId) ||
      isMissing(pending) ||
      isMissing(args.p_actor_user_id)
    ) {
      return {
        data: null,
        error: sqlError(
          "22023",
          "organizeos_agent_snapshot_prepare: missing argument"
        ),
      };
    }
    return { data: prepareChecked(args, projectId, pending), error: null };
  };
  const prepareChecked = (
    args: Record<string, unknown>,
    projectId: string,
    pending: string
  ): string | Answer => {
    const build = devBuildOf(projectId);
    if (
      build === undefined ||
      build.version !== args.p_expected_version ||
      build.lastTransactionId !== (args.p_expected_transaction_id ?? null)
    ) {
      return "moved";
    }
    let kept = false;
    if (settle(projectId)) {
      kept = true;
    } else {
      const row = snapshots.get(projectId);
      if (
        row !== undefined &&
        row.buildId === build.id &&
        row.agentVersion === null &&
        row.baseVersion === build.version &&
        row.baseTransactionId === build.lastTransactionId
      ) {
        kept = true;
      }
    }
    if (kept) {
      const row = snapshots.get(projectId)!;
      row.pendingTransactionIds = [...row.pendingTransactionIds, pending].slice(
        -20
      );
      return "kept";
    }
    // p_actor_user_id::uuid is cast only on this path
    if (
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        args.p_actor_user_id as string
      ) === false
    ) {
      return {
        data: null,
        error: sqlError("22P02", "invalid input syntax for type uuid"),
      };
    }
    snapshots.set(projectId, {
      projectId,
      buildId: build.id,
      baseVersion: build.version,
      baseTransactionId: build.lastTransactionId,
      agentVersion: null,
      agentTransactionId: null,
      pendingTransactionIds: [pending],
      actorUserId: args.p_actor_user_id as string,
      clientId: (args.p_client_id as string | null) ?? null,
      createdAt: new Date(clock).toISOString(),
      pages: build.pages,
      instances: build.instances,
      props: build.props,
      styles: build.styles,
      styleSources: build.styleSources,
      styleSourceSelections: build.styleSourceSelections,
    });
    return "taken";
  };

  const rpc = async (fn: string, args: Record<string, unknown>) => {
    calls.push({ kind: "rpc", fn, args });
    const failed = failureFor(`rpc:${fn}`);
    if (failed !== undefined) {
      return failed;
    }
    if (fn === "organizeos_agent_snapshot_prepare") {
      const answer = prepare(args);
      const data = answer.data as string | Answer | null;
      return typeof data === "object" && data !== null ? data : answer;
    }
    if (fn === "organizeos_agent_snapshot_settle") {
      return { data: settle(args.p_project_id as string), error: null };
    }
    throw new Error(`memory db: unknown function ${fn}`);
  };

  const client = { from, rpc };

  return {
    client,
    ctx: { postgrest: { client } } as unknown as AppContext,
    projects,
    builds,
    snapshots,
    calls,
    now: () => clock,
    advance: (ms: number) => {
      clock += ms;
    },
    /** The next `times` calls matching key ("Build:update", "rpc:fn") throw. */
    fail: (key: string, error: unknown, times = 1) => {
      failures.push({ key, error, times });
    },
    addProject: (row: BuildRow, isDeleted = false) => {
      projects.set(row.projectId, { id: row.projectId, isDeleted });
      builds.set(row.id, row);
    },
    devBuild: (projectId = memoryProjectId) => devBuildOf(projectId)!,
    /** A person's save in the builder: a new version, a browser transaction id. */
    personSaves: (
      projectId = memoryProjectId,
      transactionId = "browser-tx"
    ) => {
      const build = devBuildOf(projectId)!;
      build.version += 1;
      build.lastTransactionId = transactionId;
      build.updatedAt = new Date(clock).toISOString();
    },
  };
};

export type MemoryDb = ReturnType<typeof createMemoryDb>;
