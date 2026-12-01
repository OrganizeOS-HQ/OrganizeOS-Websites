// OrganizeOS fork: loading the organization's development build for the
// agent's reads and writes (OrganizeOS plan
// docs/superpowers/plans/2026-11-30-website-mcp-building-e1-fork-write-engine.md,
// task 7 and amendment B12). The project comes only from the organization id;
// the build's version, transaction id, update time and content come from one
// row read, so the pair a write is compared against is the pair its content
// was read at.
import type { CompactBuild } from "@webstudio-is/project-build";
import { loadBuildById } from "@webstudio-is/project-build/server";
import type { BuilderState } from "@webstudio-is/project-build/state";
import { loadAssetDataByProject } from "@webstudio-is/asset-uploader/server";
import {
  createClient,
  type Client,
} from "@webstudio-is/postgrest/index.server";
import type { AppContext } from "@webstudio-is/trpc-interface/index.server";
import type { Asset, AssetFolder, Instance } from "@webstudio-is/sdk";
import env from "~/env/env.server";
import { createBuilderRuntimeState } from "~/services/api-runtime.server";
import { readLiveProjectId } from "./organizeos-agent.server";
import {
  AGENT_BUSY_WINDOW_MS,
  AGENT_TRANSACTION_PREFIX,
} from "./organizeos-agent-rules.server";

export type AgentBuild = {
  projectId: string;
  buildId: string;
  version: number;
  lastTransactionId: string | null;
  updatedAt: string;
  build: CompactBuild;
  assets: Asset[];
  assetFolders: AssetFolder[];
  /** createBuilderRuntimeState(build, assets, assetFolders) */
  state: BuilderState;
  /** This project's assets whose type is image. */
  imageAssetIds: ReadonlySet<string>;
};

/**
 * Acts as the system, as the other internal routes do: a Postgres client and
 * nothing else (internal.provision.tsx builds its context the same way).
 */
export const createAgentContext = (): AppContext =>
  ({
    postgrest: {
      client: createClient(env.POSTGREST_URL, env.POSTGREST_API_KEY),
    },
  }) as AppContext;

/**
 * Every column upstream's build parser reads, plus lastTransactionId; never
 * isCleaned or publishStatus. One row, so version, transaction id and content
 * agree.
 */
export const AGENT_BUILD_COLUMNS =
  "id, projectId, version, lastTransactionId, createdAt, updatedAt, deployment, pages, projectSettings, breakpoints, styles, styleSources, styleSourceSelections, props, dataSources, resources, instances, marketplaceProduct";

type BuildRow = {
  id: string;
  projectId: string;
  version: number;
  lastTransactionId: string | null;
  updatedAt: string;
};

/**
 * Upstream's parser (with its page and form migrations) is reached only
 * through loadBuildById, which reads `Build` by id with select("*"). This
 * hands it the row already read instead of a second read, so the parsed
 * content is exactly that row. If upstream changes how it reads, this throws
 * and the agent answers unavailable; the loader's test pins it.
 */
const parseBuildRow = (row: BuildRow) =>
  loadBuildById(
    {
      postgrest: {
        client: {
          from: () => ({
            select: () => ({
              eq: () => Promise.resolve({ data: [row], error: null }),
            }),
          }),
        },
      },
    } as unknown as AppContext,
    row.id
  );

export type AgentAssetLoader = (
  projectId: string,
  ctx: AppContext
) => Promise<{ assets: Asset[]; assetFolders: AssetFolder[] }>;

// The agent acts as the system on a project the organization id derived;
// there is no user whose permit to check.
const loadProjectAssets: AgentAssetLoader = (projectId, ctx) =>
  loadAssetDataByProject(projectId, ctx, { skipPermissionsCheck: true });

export const loadAgentBuild = async (
  ctx: AppContext,
  organizationId: string,
  loadAssets: AgentAssetLoader = loadProjectAssets
): Promise<
  { ok: true; value: AgentBuild } | { ok: false; code: "not_found" }
> => {
  const client: Client = ctx.postgrest.client;
  const projectId = await readLiveProjectId(client, organizationId);
  if (projectId === undefined) {
    return { ok: false, code: "not_found" };
  }
  const [row, assetData] = await Promise.all([
    client
      .from("Build")
      .select(AGENT_BUILD_COLUMNS)
      .eq("projectId", projectId)
      .is("deployment", null)
      .order("createdAt", { ascending: false })
      .limit(1)
      .maybeSingle(),
    loadAssets(projectId, ctx),
  ]);
  if (row.error) {
    throw row.error;
  }
  if (row.data === null) {
    return { ok: false, code: "not_found" };
  }
  const buildRow = row.data as unknown as BuildRow;
  if (buildRow.projectId !== projectId) {
    return { ok: false, code: "not_found" };
  }
  const build = (await parseBuildRow(buildRow)) as CompactBuild;
  const { assets, assetFolders } = assetData;
  // only this project's assets count, whatever the loader returned
  const ownAssets = assets.filter((asset) => asset.projectId === projectId);
  return {
    ok: true,
    value: {
      projectId,
      buildId: buildRow.id,
      version: buildRow.version,
      lastTransactionId: buildRow.lastTransactionId,
      updatedAt: buildRow.updatedAt,
      build,
      assets: ownAssets,
      assetFolders,
      state: createBuilderRuntimeState(build, ownAssets, assetFolders),
      imageAssetIds: new Set(
        ownAssets
          .filter((asset) => asset.type === "image")
          .map((asset) => asset.id)
      ),
    },
  };
};

/** Each instance's parent and its index there (the first, if several). */
const parentIndex = (state: BuilderState) => {
  const parents = new Map<string, { id: string; index: number }>();
  for (const instance of state.instances?.values() ?? []) {
    instance.children.forEach((child, index) => {
      if (child.type === "id" && parents.has(child.value) === false) {
        parents.set(child.value, { id: instance.id, index });
      }
    });
  }
  return parents;
};

export const parentOf = (
  state: BuilderState,
  instanceId: Instance["id"]
): { id: string; index: number } | undefined =>
  parentIndex(state).get(instanceId);

/**
 * The page whose root the instance is under, walking parents up; undefined
 * for an orphan, a cycle, or an id the build does not hold. Never falls back
 * to the home page (upstream's findPageAndSelectorByInstanceId does).
 */
export const pageOfInstance = (
  state: BuilderState,
  instanceId: Instance["id"]
): string | undefined => {
  if (state.instances?.has(instanceId) !== true) {
    return;
  }
  const roots = new Map<string, string>();
  for (const page of state.pages?.pages.values() ?? []) {
    roots.set(page.rootInstanceId, page.id);
  }
  const parents = parentIndex(state);
  const visited = new Set<string>();
  let current: string | undefined = instanceId;
  while (current !== undefined) {
    if (visited.has(current)) {
      return;
    }
    visited.add(current);
    const pageId = roots.get(current);
    if (pageId !== undefined) {
      return pageId;
    }
    current = parents.get(current)?.id;
  }
};

export const isOnPage = (
  state: BuilderState,
  pageId: string,
  instanceId: Instance["id"]
): boolean =>
  state.pages?.pages.has(pageId) === true &&
  pageOfInstance(state, instanceId) === pageId;

/** The build was saved within the busy window; a time that does not parse counts as recent. */
export const savedRecently = (
  build: Pick<AgentBuild, "updatedAt">,
  now: number
): boolean => {
  const savedAt = Date.parse(build.updatedAt);
  return Number.isNaN(savedAt) || now - savedAt < AGENT_BUSY_WINDOW_MS;
};

/**
 * The last save was the agent's: its transaction id carries the agent prefix
 * AND the project's snapshot row, for this build, recorded it as the agent's
 * commit or as one it was about to make. A browser can choose any transaction
 * id, so the prefix alone proves nothing; a null id is a person's.
 */
export const savedByAgent = (
  build: Pick<AgentBuild, "buildId" | "lastTransactionId">,
  agentIds:
    | {
        buildId: string;
        agentTransactionId: string | null;
        pendingTransactionIds: readonly string[];
      }
    | undefined
): boolean => {
  const id = build.lastTransactionId;
  return (
    id !== null &&
    id.startsWith(AGENT_TRANSACTION_PREFIX) &&
    agentIds !== undefined &&
    agentIds.buildId === build.buildId &&
    (agentIds.agentTransactionId === id ||
      agentIds.pendingTransactionIds.includes(id))
  );
};

/** A person saved the draft within the busy window (decision 13.9-2). */
export const isBusy = (
  build: Pick<AgentBuild, "updatedAt" | "lastTransactionId" | "buildId">,
  now: number,
  agentIds: Parameters<typeof savedByAgent>[1]
): boolean =>
  savedRecently(build, now) && savedByAgent(build, agentIds) === false;
