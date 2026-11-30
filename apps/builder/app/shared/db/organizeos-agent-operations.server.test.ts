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
];

const outcomeOf = async (
  id: string,
  tool: AgentWriteTool,
  textTargetId?: string,
  styleTargetId?: string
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
    for (const [id, { tool, textTargetId, styleTargetId }] of Object.entries(
      mappedOperationTools
    )) {
      entries.push([
        `${id} as ${tool}`,
        await outcomeOf(
          id,
          tool as AgentWriteTool,
          textTargetId,
          styleTargetId
        ),
      ]);
    }
    expect(entries.length).toBe(builderRuntimeOperations.length + 11);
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
