// Loads organizeos-agent-build.json as the agent's write engine will load a
// build: the stored pages column through parsePages, then the runtime state
// with the project's assets (createBuilderRuntimeState's shape). Each call
// returns a fresh copy, so a test can change it freely.
import type { CompactBuild } from "@webstudio-is/project-build";
import {
  BuilderRuntimeError,
  executeBuilderRuntimeOperation,
  type BuilderRuntimeMutation,
} from "@webstudio-is/project-build/runtime";
import { parsePages } from "@webstudio-is/project-build/persistence";
import {
  createBuilderStateFromCompactBuild,
  type BuilderState,
} from "@webstudio-is/project-build/state";
import type { Asset, AssetFolder } from "@webstudio-is/sdk";
import buildJson from "./organizeos-agent-build.json";

export const fixtureProjectId = "fixture-project";
export const fixtureVersion = 7;

export const loadAgentFixtureBuild = () => {
  const { assets, assetFolders, pages, ...rest } = structuredClone(buildJson);
  const build = {
    ...rest,
    pages: parsePages(JSON.stringify(pages)),
  } as unknown as CompactBuild;
  return {
    build,
    assets: assets as unknown as Asset[],
    assetFolders: assetFolders as unknown as AssetFolder[],
  };
};

export const loadAgentFixture = (): {
  state: BuilderState;
  imageAssetIds: ReadonlySet<string>;
} => {
  const { build, assets, assetFolders } = loadAgentFixtureBuild();
  const state = createBuilderStateFromCompactBuild({
    ...build,
    assets,
    assetFolders,
  });
  return {
    state,
    imageAssetIds: new Set(
      assets.filter((asset) => asset.type === "image").map((asset) => asset.id)
    ),
  };
};

/** Runs one runtime operation on a fresh fixture, with ids counted from 1. */
export const runOperationOnFixture = async (
  id: string,
  input: unknown
): Promise<
  | { kind: "error"; code: string }
  | {
      kind: "mutation";
      mutation: BuilderRuntimeMutation<Record<string, unknown>>;
      state: BuilderState;
      imageAssetIds: ReadonlySet<string>;
    }
> => {
  const { state, imageAssetIds } = loadAgentFixture();
  let next = 0;
  try {
    const mutation = (await executeBuilderRuntimeOperation({
      id,
      state,
      input: structuredClone(input),
      context: {
        createId: () => `generated${(next += 1)}`,
        projectId: fixtureProjectId,
        projectVersion: fixtureVersion,
      },
    })) as BuilderRuntimeMutation<Record<string, unknown>>;
    return { kind: "mutation", mutation, state, imageAssetIds };
  } catch (error) {
    return {
      kind: "error",
      code: error instanceof BuilderRuntimeError ? error.code : "thrown",
    };
  }
};
