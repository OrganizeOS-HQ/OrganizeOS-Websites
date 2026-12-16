// The outcome table: every operation of upstream's runtime, run on the
// fixture build with one representative input, and what the agent's payload
// filter makes of its payload. Its limit (spec 13.8): it pins the outcome for
// the inputs chosen (__fixtures__/organizeos-agent-operation-inputs.ts) only.
// Beside it, a static pin of each mapped operation's contract, so an upstream
// merge that widens what one reads or writes fails here. When either file
// changes after a merge, review the change against the filters before
// accepting the new expectation (fork doc section 7).
import { describe, expect, test } from "vitest";
import {
  builderRuntimeOperations,
  getBuilderRuntimeOperation,
} from "@webstudio-is/project-build/runtime";
import { runOperationOnFixture } from "./__fixtures__/organizeos-agent-fixture";
import {
  mappedOperationTools,
  operationInputs,
} from "./__fixtures__/organizeos-agent-operation-inputs";
import {
  filterAgentPayload,
  type AgentAttachOption,
  type AgentWriteTool,
} from "./organizeos-agent-payload.server";

/** The operations the tools map to (plan, "The mapped operations"). */
const mappedOperationIds = [
  "instances.list",
  "instances.inspect",
  "breakpoints.list",
  "designTokens.list",
  "cssVariables.list",
  "fonts.list",
  "pages.create",
  "pages.update",
  "instances.insertFragment",
  "instances.setTextContent",
  "instances.updateProps",
  "instances.deleteProps",
  "styles.updateDeclarations",
  "styles.deleteDeclarations",
  "instances.move",
  "instances.duplicateAfterItself",
  "instances.delete",
  "designTokens.attach",
  "designTokens.detach",
];

const outcomeOf = async (
  id: string,
  tool: AgentWriteTool,
  textTargetId?: string,
  styleTargetId?: string,
  duplicateSourceId?: string,
  attach?: AgentAttachOption
) => {
  const ran = await runOperationOnFixture(id, operationInputs[id]);
  if (ran.kind === "error") {
    return `error:${ran.code}`;
  }
  const { mutation, state, imageAssetIds } = ran;
  if (mutation.noop === true || mutation.payload.length === 0) {
    return "noop";
  }
  const filtered = filterAgentPayload({
    tool,
    before: state,
    payload: mutation.payload,
    imageAssetIds,
    textTargetId,
    styleTargetId,
    duplicateSourceId,
    attach,
  });
  if (filtered.ok) {
    return "accepted";
  }
  const { reason, detail } = filtered.refusal;
  return detail === undefined
    ? `refused:${reason}`
    : `refused:${reason}:${detail}`;
};

const sortedObject = (entries: Array<[string, unknown]>) =>
  Object.fromEntries(
    entries.sort(([left], [right]) => (left < right ? -1 : 1))
  );

/** The thirteen mutations the write tools map to. */
const mappedMutationIds = new Set(Object.keys(mappedOperationTools));

/**
 * Operations outside the mapping that the strictest tool may still accept on
 * their fixture input, each for the reason given. Anything else accepted
 * fails here, whatever the snapshot says.
 */
const acceptedExceptions: Record<string, string> = {
  "designTokens.create":
    "adds a new token with filtered styles that nothing selects",
  "instances.clone": "copies a plain heading under the page root",
  "instances.deleteBySelector": "deletes a plain heading that holds no data",
  "instances.insertComponent": "inserts one empty div",
  "instances.insertMdxText": "inserts a paragraph of text with bold",
  "instances.wrap": "wraps a plain heading in a new div",
  "runtimeUi.integrate": "inserts the same filtered fragment as insert_html",
};

const checkAccepted = (entries: Array<[string, string]>) => {
  for (const [key, outcome] of entries) {
    if (outcome !== "accepted") {
      continue;
    }
    const [id] = key.split(" as ");
    expect(
      mappedMutationIds.has(id) || Object.hasOwn(acceptedExceptions, id),
      `${key} is accepted but neither mapped nor a listed exception`
    ).toBe(true);
  }
};

/**
 * Operations that write outside the six namespaces but whose fixture input
 * cannot run, each with the reason; every other one must be refused by the
 * filter (not stopped by the runtime), so the table proves rule 1 on it.
 */
const outsideWritesNotRun: Record<string, string> = {
  "contentBlocks.connectSource": "needs an Asset content session",
  "contentBlocks.switchSource": "needs an Asset content session",
  "contentBlocks.disconnectSource": "needs an Asset content session",
  "contentBlocks.editSource": "needs an Asset content session",
  "contentBlocks.updateFrontmatter": "needs an Asset content session",
  "contentBlocks.migrateTemplateReferences": "needs an Asset content session",
  "responseHeaders.delete":
    "needs a stored response header, which the fixture's settings lack",
  "pages.copy": "needs a full source project snapshot as input",
  "pageTemplates.update": "the fixture holds no page template",
  "pageTemplates.delete": "the fixture holds no page template",
  "pageTemplates.duplicate": "the fixture holds no page template",
  "pageTemplates.createPage": "the fixture holds no page template",
  "pageTransfer.insert": "needs a full transfer fragment of a page",
  "assetsResources.update": "the fixture holds no assets resource",
};

const sixNamespaces = new Set([
  "pages",
  "instances",
  "props",
  "styles",
  "styleSources",
  "styleSourceSelections",
]);

const checkOutsideWrites = (entries: Array<[string, string]>) => {
  const outcomes = new Map(entries);
  for (const operation of builderRuntimeOperations) {
    if (
      operation.kind !== "mutation" ||
      operation.writeNamespaces.every((namespace) =>
        sixNamespaces.has(namespace)
      ) ||
      Object.hasOwn(outsideWritesNotRun, operation.id)
    ) {
      continue;
    }
    const outcome = outcomes.get(operation.id)!;
    if (outcome === "accepted") {
      continue; // checked by checkAccepted
    }
    expect(outcome, operation.id).toMatch(/^refused:/);
  }
};

describe("the outcome table", () => {
  test("every mutation operation has an input", () => {
    const mutationIds = builderRuntimeOperations
      .filter((operation) => operation.kind === "mutation")
      .map((operation) => operation.id)
      .sort();
    expect(Object.keys(operationInputs).sort()).toEqual(mutationIds);
  });

  test("every runtime operation has a recorded outcome", async () => {
    const entries: Array<[string, string]> = [];
    for (const operation of builderRuntimeOperations) {
      entries.push([
        operation.id,
        operation.kind === "read"
          ? "read"
          : await outcomeOf(operation.id, "website_insert_html"),
      ]);
    }
    // plan amendment B9: each mapped mutation under its own tool too
    for (const [
      id,
      { tool, textTargetId, styleTargetId, duplicateSourceId, attach },
    ] of Object.entries(mappedOperationTools)) {
      entries.push([
        `${id} as ${tool}`,
        await outcomeOf(
          id,
          tool as AgentWriteTool,
          textTargetId,
          styleTargetId,
          duplicateSourceId,
          attach
        ),
      ]);
    }
    expect(entries.length).toBe(builderRuntimeOperations.length + 13);
    checkAccepted(entries);
    checkOutsideWrites(entries);
    await expect(
      `${JSON.stringify(sortedObject(entries), null, 2)}\n`
    ).toMatchFileSnapshot(
      "./__fixtures__/organizeos-agent-operation-outcomes.json"
    );
  });
});

describe("the static pin", () => {
  const keysOf = (schema: unknown): string => {
    const object = schema as {
      properties?: Record<string, unknown>;
      oneOf?: unknown[];
      anyOf?: unknown[];
    };
    const variants = object.oneOf ?? object.anyOf;
    if (variants !== undefined) {
      return variants.map(keysOf).join(" | ");
    }
    return Object.keys(object.properties ?? {})
      .sort()
      .join(",");
  };

  test("the mapped operations keep their contracts", async () => {
    const entries: Array<[string, unknown]> = mappedOperationIds.map((id) => {
      const operation = getBuilderRuntimeOperation(id);
      // Arrays are written as joined strings so the formatter keeps the file
      // as the test writes it.
      return [
        id,
        {
          kind: operation.kind,
          readNamespaces: operation.readNamespaces.join(","),
          writeNamespaces: operation.writeNamespaces.join(","),
          requiresAssets: operation.requiresAssets,
          inputKeys: keysOf(operation.inputJsonSchema),
        },
      ];
    });
    await expect(
      `${JSON.stringify(sortedObject(entries), null, 2)}\n`
    ).toMatchFileSnapshot(
      "./__fixtures__/organizeos-agent-mapped-operations.json"
    );
  });
});
