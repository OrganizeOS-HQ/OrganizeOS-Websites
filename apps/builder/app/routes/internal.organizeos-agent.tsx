import { json, type ActionFunctionArgs } from "@remix-run/server-runtime";
import { z } from "zod";
import {
  createClient,
  type Client,
} from "@webstudio-is/postgrest/index.server";
import env from "~/env/env.server";
import { isAuthorizedInternalCall } from "~/services/internal-auth.server";
import {
  listImages,
  readOverview,
  readPage,
  resolveAgentProject,
} from "~/shared/db/organizeos-agent.server";
import {
  createAgentContext,
  loadAgentBuild,
} from "~/shared/db/organizeos-agent-build.server";
import {
  AGENT_BODY_MAX_BYTES,
  agentArgs,
  envelopeText,
  type AgentFailure,
} from "~/shared/db/organizeos-agent-contract.server";
import {
  readDesign,
  readElement,
  readStructure,
} from "~/shared/db/organizeos-agent-reads.server";
import {
  readUndoStatus,
  runAgentWrite,
} from "~/shared/db/organizeos-agent-write.server";

/**
 * OrganizeOS's website agent (OrganizeOS specs
 * docs/superpowers/specs/2026-10-27-builder-agent-tools-design.md, 4.5, and
 * 2026-11-30-website-mcp-building-tools-design.md, section 13).
 *
 * Server to server only, with its own secret, ORGANIZEOS_AGENT_TOKEN. The fork
 * trusts OrganizeOS for who may act, as provisioning does: `actorUserId` is
 * never used for authorization (a write records it on its snapshot). Every id
 * comes from `organizationId`, through deriveProjectId; ids in `args` are
 * matched only inside that project's build. The operation list is closed:
 * reads, writes to the draft, and the undo of the last AI edits, eighteen
 * operations in all (seven reads, eleven writes); nothing in it publishes. Every write passes the fragment filter, the payload filter
 * and the save check (organizeos-agent-write.server.ts).
 */

// The platform waits 32 seconds for a write (E2b R4), past this limit (spec
// 4.7, 13.7); routes/trpc.$.ts sets its own.
export const config = { maxDuration: 30 };

// Like provisioning, this acts as the system: it needs only a Postgres client,
// built as internal.provision.tsx builds it.
const createAgentClient = (): Client =>
  createClient(env.POSTGREST_URL, env.POSTGREST_API_KEY);

const envelope = {
  organizationId: envelopeText(255),
  actorUserId: z.string().uuid(),
  // the MCP client id: a write stores it on the snapshot, reads ignore it
  clientId: envelopeText(255).optional(),
};

const noArgs = z.object({}).strict();

const operation = <Name extends string, Args extends z.ZodType>(
  name: Name,
  args: Args
) => z.object({ ...envelope, operation: z.literal(name), args }).strict();

const agentInput = z.discriminatedUnion("operation", [
  operation("website_overview", noArgs),
  operation(
    "website_read_page",
    z.object({ pageId: z.string().min(1).max(64) }).strict()
  ),
  operation("website_list_images", noArgs),
  operation("website_read_structure", agentArgs.website_read_structure),
  operation("website_read_element", agentArgs.website_read_element),
  operation("website_read_design", agentArgs.website_read_design),
  operation("website_undo_status", agentArgs.website_undo_status),
  operation("website_create_page", agentArgs.website_create_page),
  operation("website_update_page", agentArgs.website_update_page),
  operation("website_insert_html", agentArgs.website_insert_html),
  operation("website_set_text", agentArgs.website_set_text),
  operation("website_set_attributes", agentArgs.website_set_attributes),
  operation("website_set_styles", agentArgs.website_set_styles),
  operation("website_move_element", agentArgs.website_move_element),
  operation("website_duplicate_element", agentArgs.website_duplicate_element),
  operation("website_delete_element", agentArgs.website_delete_element),
  operation("website_restore_snapshot", agentArgs.website_restore_snapshot),
  operation("website_attach_token", agentArgs.website_attach_token),
]);

type AgentInput = z.infer<typeof agentInput>;

type AgentAnswer = { ok: true; result: unknown } | AgentFailure;

const runOperation = async (input: AgentInput): Promise<AgentAnswer> => {
  switch (input.operation) {
    // the three live reads, unchanged
    case "website_overview": {
      const client = createAgentClient();
      const project = await resolveAgentProject(client, input.organizationId);
      return project.ok
        ? { ok: true, result: readOverview(project.result) }
        : project;
    }
    case "website_read_page": {
      const client = createAgentClient();
      const project = await resolveAgentProject(client, input.organizationId);
      return project.ok ? readPage(project.result, input.args) : project;
    }
    case "website_list_images":
      return listImages(createAgentClient(), input.organizationId);

    case "website_read_structure":
    case "website_read_element":
    case "website_read_design": {
      const loaded = await loadAgentBuild(
        createAgentContext(),
        input.organizationId
      );
      if (loaded.ok === false) {
        return loaded;
      }
      if (input.operation === "website_read_structure") {
        return readStructure(loaded.value, input.args);
      }
      if (input.operation === "website_read_element") {
        return readElement(loaded.value, input.args);
      }
      return readDesign(loaded.value);
    }
    case "website_undo_status":
      return readUndoStatus(createAgentContext(), input.organizationId);

    case "website_create_page":
    case "website_update_page":
    case "website_insert_html":
    case "website_set_text":
    case "website_set_attributes":
    case "website_set_styles":
    case "website_move_element":
    case "website_duplicate_element":
    case "website_delete_element":
    case "website_restore_snapshot":
    case "website_attach_token":
      return runAgentWrite(createAgentContext(), input);
  }
};

/**
 * The body as text, refused past the cap: the declared length first, then
 * every byte read from the stream, so a body that under-declares its length
 * is cut off while it is read, never buffered whole.
 */
const readCappedBody = async (
  request: Request
): Promise<string | undefined> => {
  const declared = request.headers.get("content-length");
  if (declared !== null && Number(declared) > AGENT_BODY_MAX_BYTES) {
    return;
  }
  if (request.body === null) {
    return "";
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    length += value.byteLength;
    if (length > AGENT_BODY_MAX_BYTES) {
      await reader.cancel().catch(() => {});
      return;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return;
  }
};

const PROTOTYPE_KEYS: ReadonlySet<string> = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

/** Whether any object in the parsed body has an own key that names a prototype. */
const hasPrototypeKey = (value: unknown): boolean => {
  const stack = [value];
  while (stack.length > 0) {
    const item = stack.pop();
    if (item === null || typeof item !== "object") {
      continue;
    }
    for (const key of Object.keys(item)) {
      if (PROTOTYPE_KEYS.has(key)) {
        return true;
      }
      stack.push((item as Record<string, unknown>)[key]);
    }
  }
  return false;
};

const parseBody = async (request: Request): Promise<unknown> => {
  const text = await readCappedBody(request).catch(() => undefined);
  if (text === undefined) {
    return;
  }
  try {
    const body = JSON.parse(text) as unknown;
    // The strict schemas drop these keys silently; refuse them outright.
    return hasPrototypeKey(body) ? undefined : body;
  } catch {
    return;
  }
};

// Unset, the route is not there: 404 before any other check, so it cannot be
// discovered by probing.
const isEnabled = () =>
  env.ORGANIZEOS_AGENT_TOKEN !== undefined &&
  env.ORGANIZEOS_AGENT_TOKEN.length > 0;

const notFound = () => new Response("Not Found", { status: 404 });

const invalidInput = () =>
  json({ ok: false, code: "invalid_input" }, { status: 400 });

export const loader = () =>
  isEnabled()
    ? json({ error: "Method not allowed" }, { status: 405 })
    : notFound();

export const action = async ({ request }: ActionFunctionArgs) => {
  if (isEnabled() === false) {
    return notFound();
  }
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, { status: 405 });
  }
  // The agent token, compared in constant time, and never a cookie.
  if (isAuthorizedInternalCall(request, env.ORGANIZEOS_AGENT_TOKEN) === false) {
    return json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await parseBody(request);
  if (body === undefined) {
    return invalidInput();
  }
  const parsed = agentInput.safeParse(body);
  if (parsed.success === false) {
    return invalidInput();
  }

  try {
    return json(await runOperation(parsed.data));
  } catch (error) {
    // The operation name and the error's kind only: no ids, no body, no
    // message (a store message can quote a value).
    console.error("organizeos-agent: operation failed", {
      operation: parsed.data.operation,
      error: error instanceof Error ? error.name : typeof error,
      code:
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        typeof error.code === "string"
          ? error.code
          : undefined,
    });
    return json({ ok: false, code: "unavailable" }, { status: 500 });
  }
};
