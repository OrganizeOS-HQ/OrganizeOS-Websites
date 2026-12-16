// OrganizeOS fork: the agent endpoint's request schemas and answer shapes for
// the reads and writes the building tools add (OrganizeOS plan
// docs/superpowers/plans/2026-11-30-website-mcp-building-e1-fork-write-engine.md,
// "The endpoint contract", as amended). OrganizeOS's platform codes against
// this; change it only with a matching change to that plan. Every args object
// is strict, so an unknown key is refused before anything runs.
import { z } from "zod";
import {
  AGENT_ATTACH_MAX_ELEMENTS,
  detailOf,
  type AgentRefusalReason,
} from "./organizeos-agent-rules.server";

export const AGENT_BODY_MAX_BYTES = 131_072;

/** The contract's grammar for a failure's detail. */
export const AGENT_DETAIL_PATTERN = /^[A-Za-z0-9:_.-]{1,64}$/;

/** organizationId and clientId: no control character, NUL included. */
export const envelopeText = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .regex(/^[^\u0000-\u001f\u007f]+$/);

const id = z.string().min(1).max(64);
const position = z.union([
  z.number().int().min(0).max(10_000),
  z.literal("end"),
]);
const pageName = z.string().trim().min(1).max(100);
const pagePath = z.string().min(2).max(200);
const pageTitle = z.string().max(200);
const pageDescription = z.string().max(500);

export const AGENT_STYLE_STATE_VALUES = [
  ":hover",
  ":focus",
  ":focus-visible",
  ":focus-within",
  ":active",
  ":visited",
  "::before",
  "::after",
] as const;

export const agentArgs = {
  website_read_structure: z
    .object({
      pageId: id,
      rootId: id.optional(),
      maxDepth: z.number().int().min(0).max(10).optional(),
      // the runtime's cursor is an offset; anything else is refused here
      cursor: z
        .string()
        .regex(/^\d{1,7}$/)
        .optional(),
      limit: z.number().int().min(1).max(200).optional(),
    })
    .strict(),
  website_read_element: z.object({ pageId: id, elementId: id }).strict(),
  website_read_design: z.object({}).strict(),
  website_undo_status: z.object({}).strict(),
  website_create_page: z
    .object({
      name: pageName,
      path: pagePath,
      title: pageTitle.optional(),
      description: pageDescription.optional(),
    })
    .strict(),
  website_update_page: z
    .object({
      pageId: id,
      name: pageName.optional(),
      path: pagePath.optional(),
      title: pageTitle.optional(),
      description: pageDescription.optional(),
    })
    .strict()
    .refine(
      (args) =>
        args.name !== undefined ||
        args.path !== undefined ||
        args.title !== undefined ||
        args.description !== undefined,
      { message: "at least one change" }
    ),
  website_insert_html: z
    .object({
      pageId: id,
      parentId: id,
      position,
      // characters here; the 24,000-byte UTF-8 cap is checked in the module
      html: z.string().min(1).max(24_000),
    })
    .strict(),
  website_set_text: z
    .object({ pageId: id, elementId: id, text: z.string().max(10_000) })
    .strict(),
  website_set_attributes: z
    .object({
      pageId: id,
      elementId: id,
      set: z
        .array(
          z
            .object({
              name: z.string().min(1).max(64),
              value: z.union([
                z.string().max(2000),
                z.number().finite(),
                z.boolean(),
              ]),
            })
            .strict()
        )
        .min(1)
        .max(20)
        .optional(),
      remove: z.array(z.string().min(1).max(64)).min(1).max(20).optional(),
    })
    .strict()
    .refine(
      (args) => (args.set === undefined) !== (args.remove === undefined),
      {
        message: "exactly one of set or remove",
      }
    ),
  website_set_styles: z
    .object({
      pageId: id,
      elementId: id,
      breakpointId: id.optional(),
      state: z.enum(AGENT_STYLE_STATE_VALUES).optional(),
      css: z.string().min(1).max(4000).optional(),
      remove: z.array(z.string().min(1).max(100)).min(1).max(50).optional(),
    })
    .strict()
    .refine(
      (args) => (args.css === undefined) !== (args.remove === undefined),
      {
        message: "exactly one of css or remove",
      }
    ),
  website_move_element: z
    .object({ pageId: id, elementId: id, parentId: id, position })
    .strict(),
  website_duplicate_element: z.object({ pageId: id, elementId: id }).strict(),
  website_delete_element: z.object({ pageId: id, elementId: id }).strict(),
  website_restore_snapshot: z.object({}).strict(),
  // token reuse plan (OrganizeOS 2026-12-09), task A1-5: one of the site's
  // tokens on up to 50 elements of a page, or off them with detach: true
  website_attach_token: z
    .object({
      pageId: id,
      tokenId: id,
      elementIds: z
        .array(id)
        .min(1)
        .max(AGENT_ATTACH_MAX_ELEMENTS)
        .refine((ids) => new Set(ids).size === ids.length, {
          message: "each id once",
        }),
      detach: z.boolean().optional(),
    })
    .strict(),
} as const;

export type AgentArgs = {
  [Operation in keyof typeof agentArgs]: z.infer<(typeof agentArgs)[Operation]>;
};

export type AgentFailureCode =
  | "not_found"
  | "invalid_input"
  | "busy"
  | "not_available";

/** A domain failure, answered 200 (the platform maps reason to a sentence). */
export type AgentFailure = {
  ok: false;
  code: AgentFailureCode;
  reason?: AgentRefusalReason;
  detail?: string;
};

export type AgentAnswer<Result> = { ok: true; result: Result } | AgentFailure;

export const notFound = { ok: false, code: "not_found" } as const;
export const busy = { ok: false, code: "busy" } as const;

/**
 * The one way an invalid_input failure is made: a detail that is not a plain
 * name (the contract's grammar) is dropped, whoever passed it.
 */
export const refused = (
  reason: AgentRefusalReason,
  detail?: string
): AgentFailure => {
  const safe = detail === undefined ? undefined : detailOf(detail);
  return safe === undefined
    ? { ok: false, code: "invalid_input", reason }
    : { ok: false, code: "invalid_input", reason, detail: safe };
};

export const notAvailable = (
  reason: "nothing_to_restore" | "draft_changed" | "restore_refused"
): AgentFailure => ({ ok: false, code: "not_available", reason });

/** Fields every successful write carries. */
export type AgentWriteCommon = {
  version: number;
  undoAvailable: boolean;
  /** Hosts of absolute http(s) links the write added or changed, sorted, deduplicated. */
  externalHosts: string[];
};
