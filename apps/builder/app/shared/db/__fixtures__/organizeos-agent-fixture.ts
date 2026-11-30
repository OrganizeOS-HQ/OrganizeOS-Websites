// Loads organizeos-agent-build.json as the agent's write engine will load a
// build: the stored pages column through parsePages, then the runtime state
// with the project's assets (createBuilderRuntimeState's shape). Each call
// returns a fresh copy, so a test can change it freely.
import type { CompactBuild } from "@webstudio-is/project-build";
import { parsePages } from "@webstudio-is/project-build/persistence";
import {
  createBuilderStateFromCompactBuild,
  type BuilderState,
} from "@webstudio-is/project-build/state";
import type { Asset } from "@webstudio-is/sdk";
import buildJson from "./organizeos-agent-build.json";

export const fixtureProjectId = "fixture-project";
export const fixtureVersion = 7;

export const loadAgentFixtureBuild = () => {
  const { assets, pages, ...rest } = structuredClone(buildJson);
  const build = {
    ...rest,
    pages: parsePages(JSON.stringify(pages)),
  } as unknown as CompactBuild;
  return { build, assets: assets as unknown as Asset[] };
};

export const loadAgentFixture = (): {
  state: BuilderState;
  imageAssetIds: ReadonlySet<string>;
} => {
  const { build, assets } = loadAgentFixtureBuild();
  const state = createBuilderStateFromCompactBuild({
    ...build,
    assets,
    assetFolders: [],
  });
  return {
    state,
    imageAssetIds: new Set(
      assets.filter((asset) => asset.type === "image").map((asset) => asset.id)
    ),
  };
};
