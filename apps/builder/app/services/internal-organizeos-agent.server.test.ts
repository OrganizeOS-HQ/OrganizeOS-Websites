import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

// Routes read the environment once, when first imported
const { fake, operations, engine } = vi.hoisted(() => {
  Object.assign(process.env, {
    ORGANIZEOS_AGENT_TOKEN: "agent-secret",
    ORGANIZEOS_PROVISION_TOKEN: "provision-secret",
    POSTGREST_URL: "https://postgrest.test",
    POSTGREST_API_KEY: "postgrest-key",
  });
  return {
    fake: { client: { name: "postgrest" } },
    operations: {
      resolveAgentProject: vi.fn(),
      readOverview: vi.fn(),
      readPage: vi.fn(),
      listImages: vi.fn(),
    },
    engine: {
      context: { postgrest: { client: { name: "agent-context" } } },
      createAgentContext: vi.fn(),
      loadAgentBuild: vi.fn(),
      readStructure: vi.fn(),
      readElement: vi.fn(),
      readDesign: vi.fn(),
      readUndoStatus: vi.fn(),
      runAgentWrite: vi.fn(),
    },
  };
});

vi.mock("@webstudio-is/postgrest/index.server", () => ({
  createClient: () => fake.client,
}));

vi.mock("~/shared/db/organizeos-agent.server", () => operations);
vi.mock("~/shared/db/organizeos-agent-build.server", () => ({
  createAgentContext: engine.createAgentContext,
  loadAgentBuild: engine.loadAgentBuild,
}));
vi.mock("~/shared/db/organizeos-agent-reads.server", () => ({
  readStructure: engine.readStructure,
  readElement: engine.readElement,
  readDesign: engine.readDesign,
}));
vi.mock("~/shared/db/organizeos-agent-write.server", () => ({
  readUndoStatus: engine.readUndoStatus,
  runAgentWrite: engine.runAgentWrite,
}));

import { action, config, loader } from "~/routes/internal.organizeos-agent";

const organizationId = "org-1";
const actorUserId = "8f14e45f-ceea-467f-a8f5-1f1f2d1f0b4e";
const resolvedProject = { projectId: "derived" };
const agentBuild = { projectId: "derived", version: 7 };

const post = (
  body: unknown,
  {
    token = "agent-secret",
    headers = {},
  }: { token?: string | null; headers?: Record<string, string> } = {}
) =>
  new Request("https://builder.test/internal/organizeos-agent", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token === null ? {} : { Authorization: token }),
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const call = async (request: Request) => {
  const response = await action({
    request,
    params: {},
    context: {},
  } as never);
  const text = await response.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    // a plain body
  }
  return { status: response.status, body };
};

const valid = (operation: string, args: unknown = {}) => ({
  organizationId,
  actorUserId,
  operation,
  args,
});

beforeEach(() => {
  operations.resolveAgentProject.mockResolvedValue({
    ok: true,
    result: resolvedProject,
  });
  operations.readOverview.mockReturnValue({ hasWebsite: true, pages: [] });
  operations.readPage.mockReturnValue({
    ok: true,
    result: { page: { id: "page-1" }, sections: [] },
  });
  operations.listImages.mockResolvedValue({
    ok: true,
    result: { images: [] },
  });
  engine.createAgentContext.mockReturnValue(engine.context);
  engine.loadAgentBuild.mockResolvedValue({ ok: true, value: agentBuild });
  engine.readStructure.mockResolvedValue({
    ok: true,
    result: { read: "structure" },
  });
  engine.readElement.mockResolvedValue({
    ok: true,
    result: { read: "element" },
  });
  engine.readDesign.mockResolvedValue({ ok: true, result: { read: "design" } });
  engine.readUndoStatus.mockResolvedValue({
    ok: true,
    result: { undoAvailable: false, takenAt: null },
  });
  engine.runAgentWrite.mockResolvedValue({
    ok: true,
    result: { version: 8, undoAvailable: true, externalHosts: [] },
  });
});

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("the secret", () => {
  test("unset or empty, the route answers 404 before any other check", async () => {
    const saved = process.env.ORGANIZEOS_AGENT_TOKEN;
    try {
      for (const value of [undefined, ""]) {
        vi.resetModules();
        if (value === undefined) {
          delete process.env.ORGANIZEOS_AGENT_TOKEN;
        } else {
          process.env.ORGANIZEOS_AGENT_TOKEN = value;
        }
        const route = await import("~/routes/internal.organizeos-agent");
        const response = await route.action({
          request: post(valid("website_overview"), { token: value ?? null }),
          params: {},
          context: {},
        } as never);
        expect(response.status).toBe(404);
        // A GET, a bad body: still 404.
        expect(
          (
            await route.action({
              request: new Request(
                "https://builder.test/internal/organizeos-agent"
              ),
              params: {},
              context: {},
            } as never)
          ).status
        ).toBe(404);
        expect((route.loader() as Response).status).toBe(404);
      }
      expect(operations.resolveAgentProject).not.toHaveBeenCalled();
      expect(operations.listImages).not.toHaveBeenCalled();
    } finally {
      process.env.ORGANIZEOS_AGENT_TOKEN = saved;
      vi.resetModules();
    }
  });

  test("a wrong or missing token answers 401", async () => {
    expect(
      (await call(post(valid("website_overview"), { token: "nope" }))).status
    ).toBe(401);
    expect(
      (await call(post(valid("website_overview"), { token: null }))).status
    ).toBe(401);
    // The provisioning token is not this route's secret.
    expect(
      (
        await call(
          post(valid("website_overview"), { token: "provision-secret" })
        )
      ).status
    ).toBe(401);
    expect(operations.resolveAgentProject).not.toHaveBeenCalled();
  });

  test("a request carrying a cookie answers 401, even with the right token", async () => {
    const { status } = await call(
      post(valid("website_overview"), { headers: { Cookie: "session=1" } })
    );
    expect(status).toBe(401);
    expect(operations.resolveAgentProject).not.toHaveBeenCalled();
  });
});

describe("the method", () => {
  test("GET answers 405", async () => {
    const { status } = await call(
      new Request("https://builder.test/internal/organizeos-agent", {
        method: "GET",
        headers: { Authorization: "agent-secret" },
      })
    );
    expect(status).toBe(405);
    expect((loader() as Response).status).toBe(405);
  });
});

describe("the body", () => {
  test.each([
    ["an unknown operation", valid("website_publish")],
    [
      "an unknown top-level key",
      { ...valid("website_overview"), projectId: "p" },
    ],
    ["an unknown args key", valid("website_overview", { pageId: "page-1" })],
    [
      "an unknown read_page args key",
      valid("website_read_page", { pageId: "page-1", instanceId: "i" }),
    ],
    ["a missing pageId", valid("website_read_page", {})],
    ["an empty pageId", valid("website_read_page", { pageId: "" })],
    [
      "a pageId over 64 characters",
      valid("website_read_page", { pageId: "p".repeat(65) }),
    ],
    ["a non-string pageId", valid("website_read_page", { pageId: 7 })],
    [
      "missing args",
      { organizationId, actorUserId, operation: "website_overview" },
    ],
    [
      "an empty organizationId",
      { ...valid("website_overview"), organizationId: "" },
    ],
    [
      "an actorUserId that is not a uuid",
      { ...valid("website_overview"), actorUserId: "user-1" },
    ],
  ])("%s answers 400 invalid_input", async (_name, body) => {
    expect(await call(post(body))).toEqual({
      status: 400,
      body: { ok: false, code: "invalid_input" },
    });
    expect(operations.resolveAgentProject).not.toHaveBeenCalled();
    expect(operations.listImages).not.toHaveBeenCalled();
  });

  test("a body that is not JSON answers 400 invalid_input", async () => {
    expect(await call(post("{not json"))).toEqual({
      status: 400,
      body: { ok: false, code: "invalid_input" },
    });
  });
});

describe("the operations", () => {
  test("website_overview resolves the org's project and reads its overview", async () => {
    const { status, body } = await call(post(valid("website_overview")));
    expect(status).toBe(200);
    expect(body).toEqual({
      ok: true,
      result: { hasWebsite: true, pages: [] },
    });
    expect(operations.resolveAgentProject).toHaveBeenCalledWith(
      fake.client,
      organizationId
    );
    expect(operations.readOverview).toHaveBeenCalledWith(resolvedProject);
  });

  test("website_read_page reads the page id inside the resolved project", async () => {
    const { status, body } = await call(
      post(valid("website_read_page", { pageId: "page-1" }))
    );
    expect(status).toBe(200);
    expect(body).toEqual({
      ok: true,
      result: { page: { id: "page-1" }, sections: [] },
    });
    expect(operations.resolveAgentProject).toHaveBeenCalledWith(
      fake.client,
      organizationId
    );
    expect(operations.readPage).toHaveBeenCalledWith(resolvedProject, {
      pageId: "page-1",
    });
  });

  test("website_list_images lists the org's images", async () => {
    const { status, body } = await call(post(valid("website_list_images")));
    expect(status).toBe(200);
    expect(body).toEqual({ ok: true, result: { images: [] } });
    expect(operations.listImages).toHaveBeenCalledWith(
      fake.client,
      organizationId
    );
    expect(operations.resolveAgentProject).not.toHaveBeenCalled();
  });

  test("no project answers 200 not_found", async () => {
    operations.resolveAgentProject.mockResolvedValue({
      ok: false,
      code: "not_found",
    });
    expect(await call(post(valid("website_overview")))).toEqual({
      status: 200,
      body: { ok: false, code: "not_found" },
    });
    expect(
      await call(post(valid("website_read_page", { pageId: "page-1" })))
    ).toEqual({ status: 200, body: { ok: false, code: "not_found" } });
    expect(operations.readOverview).not.toHaveBeenCalled();
    expect(operations.readPage).not.toHaveBeenCalled();
  });

  test("a page not in the project answers 200 not_found", async () => {
    operations.readPage.mockReturnValue({ ok: false, code: "not_found" });
    expect(
      await call(post(valid("website_read_page", { pageId: "elsewhere" })))
    ).toEqual({ status: 200, body: { ok: false, code: "not_found" } });
  });

  test("a thrown error answers 500 unavailable, with no detail in the answer or the log", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    operations.resolveAgentProject.mockRejectedValue(
      Object.assign(new Error(`invalid input for ${organizationId}`), {
        code: "22P02",
      })
    );
    const { status, body } = await call(
      post(valid("website_read_page", { pageId: "page-secret" }))
    );
    expect(status).toBe(500);
    expect(body).toEqual({ ok: false, code: "unavailable" });

    expect(consoleError).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(consoleError.mock.calls);
    expect(logged).toContain("website_read_page");
    expect(logged).not.toContain(organizationId);
    expect(logged).not.toContain("page-secret");
    expect(logged).not.toContain(actorUserId);
    expect(logged).not.toContain("invalid input");
  });
});

// --- the building tools (OrganizeOS spec 2026-11-30-website-mcp-building-tools-design.md, 13) ---

const validArgs = {
  website_read_structure: {
    pageId: "p",
    rootId: "r",
    maxDepth: 2,
    cursor: "3",
    limit: 10,
  },
  website_read_element: { pageId: "p", elementId: "e" },
  website_read_design: {},
  website_undo_status: {},
  website_create_page: {
    name: "Team",
    path: "/team",
    title: "T",
    description: "D",
  },
  website_update_page: { pageId: "p", name: "N" },
  website_insert_html: {
    pageId: "p",
    parentId: "e",
    position: "end",
    html: "<p>x</p>",
  },
  website_set_text: { pageId: "p", elementId: "e", text: "x" },
  website_set_attributes: {
    pageId: "p",
    elementId: "e",
    set: [{ name: "title", value: "x" }],
  },
  website_set_styles: { pageId: "p", elementId: "e", css: "color: red" },
  website_move_element: {
    pageId: "p",
    elementId: "e",
    parentId: "q",
    position: 0,
  },
  website_duplicate_element: { pageId: "p", elementId: "e" },
  website_delete_element: { pageId: "p", elementId: "e" },
  website_restore_snapshot: {},
} as const;

const newOperations = Object.keys(validArgs) as Array<keyof typeof validArgs>;
const writes = newOperations.filter(
  (name) =>
    name !== "website_read_structure" &&
    name !== "website_read_element" &&
    name !== "website_read_design" &&
    name !== "website_undo_status"
);

const nothingRan = () => {
  for (const mock of [
    engine.loadAgentBuild,
    engine.readUndoStatus,
    engine.runAgentWrite,
    operations.resolveAgentProject,
    operations.listImages,
  ]) {
    expect(mock).not.toHaveBeenCalled();
  }
};

describe("the building tools' strict body", () => {
  test("every new operation's valid args pass", async () => {
    for (const name of newOperations) {
      expect((await call(post(valid(name, validArgs[name])))).status).toBe(200);
    }
  });

  test.each(newOperations)(
    "%s refuses an unknown args key and an unknown envelope key",
    async (name) => {
      for (const body of [
        valid(name, { ...validArgs[name], extra: 1 }),
        { ...valid(name, validArgs[name]), projectId: "p" },
      ]) {
        expect(await call(post(body))).toEqual({
          status: 400,
          body: { ok: false, code: "invalid_input" },
        });
      }
      nothingRan();
    }
  );

  test.each([
    ["an unknown operation", valid("website_publish", {})],
    [
      "website_guide (the platform's, not the fork's)",
      valid("website_guide", {}),
    ],
    [
      "set_attributes with both forms",
      valid("website_set_attributes", {
        pageId: "p",
        elementId: "e",
        set: [{ name: "title", value: "x" }],
        remove: ["title"],
      }),
    ],
    [
      "set_attributes with neither form",
      valid("website_set_attributes", { pageId: "p", elementId: "e" }),
    ],
    [
      "set_attributes with an unknown item key",
      valid("website_set_attributes", {
        pageId: "p",
        elementId: "e",
        set: [{ name: "title", value: "x", type: "expression" }],
      }),
    ],
    [
      "set_attributes with an object value",
      valid("website_set_attributes", {
        pageId: "p",
        elementId: "e",
        set: [{ name: "title", value: { type: "expression" } }],
      }),
    ],
    [
      "set_attributes with 21 items",
      valid("website_set_attributes", {
        pageId: "p",
        elementId: "e",
        remove: Array.from({ length: 21 }, (_, index) => `a${index}`),
      }),
    ],
    [
      "set_styles with both forms",
      valid("website_set_styles", {
        pageId: "p",
        elementId: "e",
        css: "color: red",
        remove: ["color"],
      }),
    ],
    [
      "set_styles with neither form",
      valid("website_set_styles", { pageId: "p", elementId: "e" }),
    ],
    [
      "set_styles with a state outside the list",
      valid("website_set_styles", {
        pageId: "p",
        elementId: "e",
        state: ":nth-child(2)",
        css: "color: red",
      }),
    ],
    [
      "update_page with no change",
      valid("website_update_page", { pageId: "p" }),
    ],
    [
      "create_page with a blank name",
      valid("website_create_page", { name: "   ", path: "/x" }),
    ],
    [
      "insert_html over 24,000 characters",
      valid("website_insert_html", {
        pageId: "p",
        parentId: "e",
        position: 0,
        html: "x".repeat(24_001),
      }),
    ],
    [
      "insert_html at a negative position",
      valid("website_insert_html", {
        pageId: "p",
        parentId: "e",
        position: -1,
        html: "x",
      }),
    ],
    [
      "move to a position that is not end",
      valid("website_move_element", {
        pageId: "p",
        elementId: "e",
        parentId: "q",
        position: "start",
      }),
    ],
    [
      "read_structure deeper than 10",
      valid("website_read_structure", { pageId: "p", maxDepth: 11 }),
    ],
    [
      "set_text over 10,000 characters",
      valid("website_set_text", {
        pageId: "p",
        elementId: "e",
        text: "x".repeat(10_001),
      }),
    ],
    [
      "a clientId over 255 characters",
      {
        ...valid("website_set_text", validArgs.website_set_text),
        clientId: "c".repeat(256),
      },
    ],
    ...(["garbage", "-1", "eyJvZmZzZXQiOjN9", "12345678", "3 ", ""].map(
      (cursor) => [
        `a read_structure cursor ${JSON.stringify(cursor)}`,
        valid("website_read_structure", { pageId: "p", cursor }),
      ]
    ) as Array<[string, unknown]>),
    [
      "a NUL in organizationId",
      { ...valid("website_undo_status", {}), organizationId: "org\u0000x" },
    ],
    [
      "a newline in organizationId",
      { ...valid("website_undo_status", {}), organizationId: "org\nx" },
    ],
    [
      "a NUL in clientId",
      {
        ...valid("website_set_text", validArgs.website_set_text),
        clientId: "c\u0000",
      },
    ],
    [
      "a DEL in clientId",
      {
        ...valid("website_set_text", validArgs.website_set_text),
        clientId: "c\u007f",
      },
    ],
    [
      "an empty clientId",
      {
        ...valid("website_set_text", validArgs.website_set_text),
        clientId: "",
      },
    ],
  ])("%s answers 400 invalid_input", async (_name, body) => {
    expect(await call(post(body))).toEqual({
      status: 400,
      body: { ok: false, code: "invalid_input" },
    });
    nothingRan();
  });

  test("a body over 131,072 bytes answers 400, by its declared length or by what is read", async () => {
    const big = JSON.stringify({
      ...valid("website_set_text", validArgs.website_set_text),
      args: { ...validArgs.website_set_text, text: "x" },
      padding: "y".repeat(131_072),
    });
    expect(await call(post(big))).toEqual({
      status: 400,
      body: { ok: false, code: "invalid_input" },
    });
    // a stream that never declares its length is counted as it is read
    let pulled = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1;
        controller.enqueue(new Uint8Array(16_384).fill(32));
        if (pulled > 100) {
          controller.close();
        }
      },
    });
    const request = new Request(
      "https://builder.test/internal/organizeos-agent",
      {
        method: "POST",
        headers: { Authorization: "agent-secret" },
        body: stream,
        duplex: "half",
      } as RequestInit
    );
    expect(await call(request)).toEqual({
      status: 400,
      body: { ok: false, code: "invalid_input" },
    });
    expect(pulled).toBeLessThan(20);
    nothingRan();
  });

  test("a body at the cap is parsed", async () => {
    const base = JSON.stringify(valid("website_undo_status", {}));
    // pad with JSON whitespace up to exactly the cap
    const body = base + " ".repeat(131_072 - base.length);
    expect((await call(post(body))).status).toBe(200);
  });

  test("a body that is not UTF-8 answers 400", async () => {
    const request = new Request(
      "https://builder.test/internal/organizeos-agent",
      {
        method: "POST",
        headers: { Authorization: "agent-secret" },
        body: new Uint8Array([0x7b, 0xff, 0x7d]),
      }
    );
    expect((await call(request)).status).toBe(400);
  });
});

describe("the building tools' dispatch", () => {
  test("the three new reads load the organization's build and read it", async () => {
    expect(
      await call(
        post(valid("website_read_structure", validArgs.website_read_structure))
      )
    ).toEqual({
      status: 200,
      body: { ok: true, result: { read: "structure" } },
    });
    expect(engine.loadAgentBuild).toHaveBeenLastCalledWith(
      engine.context,
      organizationId
    );
    expect(engine.readStructure).toHaveBeenCalledWith(
      agentBuild,
      validArgs.website_read_structure
    );

    expect(
      await call(
        post(valid("website_read_element", validArgs.website_read_element))
      )
    ).toEqual({ status: 200, body: { ok: true, result: { read: "element" } } });
    expect(engine.readElement).toHaveBeenCalledWith(
      agentBuild,
      validArgs.website_read_element
    );

    expect(await call(post(valid("website_read_design", {})))).toEqual({
      status: 200,
      body: { ok: true, result: { read: "design" } },
    });
    expect(engine.readDesign).toHaveBeenCalledWith(agentBuild);
    expect(engine.loadAgentBuild).toHaveBeenCalledTimes(3);
  });

  test("a read of an organization with no project answers not_found", async () => {
    engine.loadAgentBuild.mockResolvedValue({ ok: false, code: "not_found" });
    expect(await call(post(valid("website_read_design", {})))).toEqual({
      status: 200,
      body: { ok: false, code: "not_found" },
    });
    expect(engine.readDesign).not.toHaveBeenCalled();
  });

  test("website_undo_status reads the organization's undo status", async () => {
    expect(await call(post(valid("website_undo_status", {})))).toEqual({
      status: 200,
      body: { ok: true, result: { undoAvailable: false, takenAt: null } },
    });
    expect(engine.readUndoStatus).toHaveBeenCalledWith(
      engine.context,
      organizationId
    );
  });

  test.each(writes)(
    "%s dispatches to the write module with the organization from the envelope",
    async (name) => {
      expect(await call(post(valid(name, validArgs[name])))).toEqual({
        status: 200,
        body: {
          ok: true,
          result: { version: 8, undoAvailable: true, externalHosts: [] },
        },
      });
      expect(engine.runAgentWrite).toHaveBeenCalledWith(engine.context, {
        organizationId,
        actorUserId,
        clientId: undefined,
        operation: name,
        args: validArgs[name],
      });
      expect(operations.resolveAgentProject).not.toHaveBeenCalled();
    }
  );

  test("clientId is optional, at most 255 characters, and reaches the write module", async () => {
    const clientId = "c".repeat(255);
    expect(
      (
        await call(
          post({
            ...valid("website_set_text", validArgs.website_set_text),
            clientId,
          })
        )
      ).status
    ).toBe(200);
    expect(engine.runAgentWrite).toHaveBeenCalledWith(
      engine.context,
      expect.objectContaining({ clientId })
    );
    // the live reads accept and ignore it
    expect(
      (await call(post({ ...valid("website_overview"), clientId: "c" }))).status
    ).toBe(200);
  });

  test("a write's refusal is answered 200 with code, reason and detail", async () => {
    const refusal = {
      ok: false,
      code: "invalid_input",
      reason: "tag_not_allowed",
      detail: "script",
    };
    engine.runAgentWrite.mockResolvedValue(refusal);
    expect(
      await call(
        post(valid("website_insert_html", validArgs.website_insert_html))
      )
    ).toEqual({ status: 200, body: refusal });
    engine.runAgentWrite.mockResolvedValue({ ok: false, code: "busy" });
    expect(
      await call(post(valid("website_set_text", validArgs.website_set_text)))
    ).toEqual({ status: 200, body: { ok: false, code: "busy" } });
    engine.runAgentWrite.mockResolvedValue({
      ok: false,
      code: "not_available",
      reason: "draft_changed",
    });
    expect(await call(post(valid("website_restore_snapshot", {})))).toEqual({
      status: 200,
      body: { ok: false, code: "not_available", reason: "draft_changed" },
    });
  });

  test("a write that throws answers 500 unavailable, logging the operation and kind only", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    engine.runAgentWrite.mockRejectedValue(
      Object.assign(new Error("<p>secret html</p>"), { code: "57014" })
    );
    expect(
      await call(
        post(valid("website_insert_html", validArgs.website_insert_html))
      )
    ).toEqual({ status: 500, body: { ok: false, code: "unavailable" } });
    const logged = JSON.stringify(consoleError.mock.calls);
    expect(logged).toContain("website_insert_html");
    expect(logged).not.toContain("secret html");
    expect(logged).not.toContain("<p>x</p>");
    expect(logged).not.toContain(organizationId);
  });

  test("a new operation is still behind the secret, the method and the cookie rule", async () => {
    const body = valid(
      "website_delete_element",
      validArgs.website_delete_element
    );
    expect((await call(post(body, { token: "nope" }))).status).toBe(401);
    expect(
      (await call(post(body, { headers: { Cookie: "s=1" } }))).status
    ).toBe(401);
    expect(
      (
        await call(
          new Request("https://builder.test/internal/organizeos-agent", {
            method: "PUT",
            headers: { Authorization: "agent-secret" },
            body: JSON.stringify(body),
          })
        )
      ).status
    ).toBe(405);
    expect(engine.runAgentWrite).not.toHaveBeenCalled();
  });

  test("the route outlives the platform's 20-second write timeout", () => {
    expect(config).toEqual({ maxDuration: 30 });
  });
});

describe("prototype keys (review finding 6)", () => {
  test.each([
    [
      "__proto__ at the top",
      '{"__proto__":{"x":1},"organizationId":"org-1","actorUserId":"8f14e45f-ceea-467f-a8f5-1f1f2d1f0b4e","operation":"website_undo_status","args":{}}',
    ],
    [
      "__proto__ in args",
      '{"organizationId":"org-1","actorUserId":"8f14e45f-ceea-467f-a8f5-1f1f2d1f0b4e","operation":"website_undo_status","args":{"__proto__":{}}}',
    ],
    [
      "constructor deep in an item",
      '{"organizationId":"org-1","actorUserId":"8f14e45f-ceea-467f-a8f5-1f1f2d1f0b4e","operation":"website_set_attributes","args":{"pageId":"p","elementId":"e","set":[{"name":"title","value":"x","constructor":1}]}}',
    ],
    [
      "prototype in args",
      '{"organizationId":"org-1","actorUserId":"8f14e45f-ceea-467f-a8f5-1f1f2d1f0b4e","operation":"website_read_design","args":{"prototype":1}}',
    ],
  ])("%s answers 400 invalid_input", async (_name, body) => {
    expect(await call(post(body))).toEqual({
      status: 400,
      body: { ok: false, code: "invalid_input" },
    });
    nothingRan();
  });

  test("the same words as values are fine", async () => {
    expect(
      (
        await call(
          post(
            valid("website_set_text", {
              pageId: "p",
              elementId: "e",
              text: "__proto__ constructor prototype",
            })
          )
        )
      ).status
    ).toBe(200);
  });
});
