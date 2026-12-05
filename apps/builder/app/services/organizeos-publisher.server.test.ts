import { describe, expect, test, vi } from "vitest";
import {
  createOrganizeosPublisher,
  createOrganizeosPublisherClient,
  parseOrganizationIdFromServiceEmail,
  resolveOrganizationIdForBuild,
} from "./organizeos-publisher.server";

type StatusUpdate = { table: string; values: unknown; buildId: string };

/**
 * A minimal client: `rows` answers the build -> project -> owner lookups, and
 * every publishStatus update is recorded in `statusUpdates`. With
 * `failUpdates` the status write reports a store error instead.
 */
const makeClient = (
  rows: Record<string, Record<string, unknown> | null>,
  statusUpdates: Array<StatusUpdate> = [],
  { failUpdates = false }: { failUpdates?: boolean } = {}
) => ({
  from: (table: string) => ({
    select: () => ({
      eq: () => ({
        single: async () => ({
          data: rows[table] ?? null,
          error: rows[table] === null ? { message: "not found" } : null,
        }),
      }),
    }),
    update: (values: unknown) => ({
      eq: (_column: string, buildId: string) => ({
        not: () => ({
          select: async (): Promise<{
            data: Array<{ id: string }> | null;
            error: unknown;
          }> => {
            if (failUpdates) {
              return { data: null, error: { message: "down" } };
            }
            statusUpdates.push({ table, values, buildId });
            return { data: [{ id: buildId }], error: null };
          },
        }),
      }),
    }),
  }),
});

const ORG_ID = "f0e1d2c3-b4a5-4697-8877-665544332211";
const pagesOf = (rootInstanceId: string) =>
  JSON.stringify({
    meta: {},
    homePage: {
      id: "home",
      name: "Home",
      path: "",
      title: '"Home"',
      rootInstanceId,
      meta: {},
    },
    pages: [],
    folders: [{ id: "root", name: "Root", slug: "", children: ["home"] }],
  });

/** A build's form columns: a body holding one Signup Form with an Email Field. */
const formBuild = ({
  marked,
  component = "@organizeos/site-components:SignupForm",
}: {
  marked: boolean;
  component?: string;
}) => ({
  instances: JSON.stringify([
    {
      type: "instance",
      id: "body",
      component: "Body",
      children: [{ type: "id", value: "root" }],
    },
    {
      type: "instance",
      id: "root",
      component,
      children: [{ type: "id", value: "email" }],
    },
    {
      type: "instance",
      id: "email",
      component: "@organizeos/site-components:Field",
      children: [],
    },
  ]),
  props: JSON.stringify([
    ...(marked
      ? [
          {
            id: "p0",
            instanceId: "root",
            name: "siteForm",
            type: "string",
            value: "contact-signup",
          },
        ]
      : []),
    {
      id: "p1",
      instanceId: "root",
      name: "record",
      type: "string",
      value: "51000000-0000-4000-8000-000000000001",
    },
    {
      id: "p2",
      instanceId: "email",
      name: "field",
      type: "string",
      value: "email",
    },
  ]),
  pages: pagesOf("body"),
});

const HAPPY_ROWS = {
  // An empty build: a body and nothing in it.
  Build: {
    projectId: "proj-1",
    instances: JSON.stringify([
      { type: "instance", id: "body", component: "Body", children: [] },
    ]),
    props: "[]",
    pages: pagesOf("body"),
  },
  Project: { userId: "svc-user-1" },
  User: { email: `org+${ORG_ID}@svc.organizeos.internal` },
};

describe("parseOrganizationIdFromServiceEmail", () => {
  test("extracts the org id from a synthetic owner email", () => {
    expect(
      parseOrganizationIdFromServiceEmail(
        `org+${ORG_ID}@svc.organizeos.internal`
      )
    ).toBe(ORG_ID);
  });

  test("returns null for human emails", () => {
    expect(parseOrganizationIdFromServiceEmail("admin@example.org")).toBeNull();
    expect(
      parseOrganizationIdFromServiceEmail("org+x@svc.other.internal")
    ).toBeNull();
  });
});

describe("resolveOrganizationIdForBuild", () => {
  test("resolves build -> project -> service owner -> org id", async () => {
    expect(
      await resolveOrganizationIdForBuild(makeClient(HAPPY_ROWS), "build-1")
    ).toBe(ORG_ID);
  });

  test("returns null when the owner is a human account", async () => {
    const client = makeClient({
      ...HAPPY_ROWS,
      User: { email: "human@example.org" },
    });
    expect(await resolveOrganizationIdForBuild(client, "build-1")).toBeNull();
  });

  test("returns null when any hop is missing", async () => {
    const client = makeClient({ ...HAPPY_ROWS, Project: null });
    expect(await resolveOrganizationIdForBuild(client, "build-1")).toBeNull();
  });
});

describe("createOrganizeosPublisher", () => {
  const deps = {
    client: makeClient(HAPPY_ROWS),
    repo: "OrganizeOS-HQ/OrganizeOS-Websites",
    githubToken: "gh-token",
    // OrganizeOS fork: the cases below are a builder whose embeds may not ship
    embedsMayShip: false,
  };

  // OrganizeOS fork: the embeds input goes only when it is true, so a
  // dispatch to a workflow that does not declare it (a revert) still works
  // while the switch is off (spec 2026-11-20, 4.3)
  test("dispatches embeds only when the builder ships them", async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 204 }));
    const off = createOrganizeosPublisherClient({ ...deps, fetcher });
    await off.publish.mutate({ buildId: "build-1", destination: "saas" });
    await off.publish.mutate({
      buildId: "build-1",
      destination: "saas",
      targets: ["builtin"],
      expectedOrganizationId: ORG_ID,
    });
    const on = createOrganizeosPublisherClient({
      ...deps,
      fetcher,
      embedsMayShip: true,
    });
    await on.publish.mutate({ buildId: "build-1", destination: "saas" });
    await on.publish.mutate({
      buildId: "build-1",
      destination: "saas",
      targets: ["builtin"],
      expectedOrganizationId: ORG_ID,
    });

    const bodies = (
      fetcher.mock.calls as unknown as Array<[string, RequestInit]>
    ).map(([, init]) => init.body as string);
    expect(bodies[0]).toBe(
      `{"ref":"main","inputs":{"build_id":"build-1","organization_id":"${ORG_ID}"}}`
    );
    expect("embeds" in JSON.parse(bodies[1]).inputs).toBe(false);
    expect(JSON.parse(bodies[2]).inputs.embeds).toBe("true");
    expect(JSON.parse(bodies[3]).inputs).toEqual({
      build_id: "build-1",
      organization_id: ORG_ID,
      targets: '["builtin"]',
      embeds: "true",
    });
  });

  test("dispatches the workflow with build + org inputs", async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 204 }));
    const publisher = createOrganizeosPublisher({ ...deps, fetcher });

    const result = await (
      publisher.publish.mutate as (input: {
        buildId: string;
      }) => Promise<{ success: boolean }>
    )({ buildId: "build-1" });

    expect(result).toEqual({ success: true });
    const [url, init] = fetcher.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(
      "https://api.github.com/repos/OrganizeOS-HQ/OrganizeOS-Websites/actions/workflows/publish-site.yml/dispatches"
    );
    expect(JSON.parse(init.body as string)).toEqual({
      ref: "main",
      inputs: { build_id: "build-1", organization_id: ORG_ID },
    });
  });

  test("without targets the dispatch body is byte for byte what it was", async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 204 }));
    const publisher = createOrganizeosPublisherClient({ ...deps, fetcher });

    await publisher.publish.mutate({ buildId: "build-1", destination: "saas" });

    const [, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.body).toBe(
      `{"ref":"main","inputs":{"build_id":"build-1","organization_id":"${ORG_ID}"}}`
    );
  });

  test("with targets the dispatch adds them as one JSON input", async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 204 }));
    const publisher = createOrganizeosPublisherClient({ ...deps, fetcher });

    const result = await publisher.publish.mutate({
      buildId: "build-1",
      destination: "saas",
      targets: ["builtin", "www.example.org"],
      expectedOrganizationId: ORG_ID,
    });

    expect(result).toEqual({ success: true });
    const [, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      ref: "main",
      inputs: {
        build_id: "build-1",
        organization_id: ORG_ID,
        targets: '["builtin","www.example.org"]',
      },
    });
  });

  test("with replacePages the dispatch adds replace_pages true, and only then", async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 204 }));
    const publisher = createOrganizeosPublisherClient({ ...deps, fetcher });

    await publisher.publish.mutate({
      buildId: "build-1",
      destination: "saas",
      targets: ["www.example.org"],
      replacePages: true,
      expectedOrganizationId: ORG_ID,
    });
    await publisher.publish.mutate({
      buildId: "build-1",
      destination: "saas",
      targets: ["www.example.org"],
      expectedOrganizationId: ORG_ID,
    });

    const bodies = (
      fetcher.mock.calls as unknown as Array<[string, RequestInit]>
    ).map(([, init]) => JSON.parse(init.body as string));
    expect(bodies[0].inputs).toEqual({
      build_id: "build-1",
      organization_id: ORG_ID,
      targets: '["www.example.org"]',
      replace_pages: "true",
    });
    expect("replace_pages" in bodies[1].inputs).toBe(false);
  });

  test("a build whose project resolves to another org than the caller's is marked FAILED and never dispatched", async () => {
    const statusUpdates: Array<StatusUpdate> = [];
    const fetcher = vi.fn();
    const publisher = createOrganizeosPublisherClient({
      ...deps,
      client: makeClient(HAPPY_ROWS, statusUpdates),
      fetcher,
    });

    const result = await publisher.publish.mutate({
      buildId: "build-1",
      targets: ["builtin"],
      expectedOrganizationId: "00000000-0000-4000-8000-000000000000",
    });

    expect(result).toEqual({
      success: false,
      error: "This project cannot be published.",
      organizationMismatch: true,
    });
    expect(fetcher).not.toHaveBeenCalled();
    expect(statusUpdates.map((update) => update.values)).toEqual([
      { publishStatus: "FAILED" },
    ]);
  });

  test("a 422 for an input the workflow does not declare is a setup failure and marks the build FAILED", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const statusUpdates: Array<StatusUpdate> = [];
    const publisher = createOrganizeosPublisherClient({
      ...deps,
      client: makeClient(HAPPY_ROWS, statusUpdates),
      fetcher: vi.fn(
        async () =>
          new Response('{"message":"Unexpected inputs provided"}', {
            status: 422,
          })
      ),
    });

    const result = await publisher.publish.mutate({
      buildId: "build-1",
      targets: ["builtin"],
    });

    expect(result.success).toBe(false);
    expect(result.success === false && result.error).toMatch(/not set up/i);
    expect(statusUpdates.map((update) => update.values)).toEqual([
      { publishStatus: "FAILED" },
    ]);
  });

  test("leaves the build pending while the executor runs", async () => {
    const statusUpdates: Array<StatusUpdate> = [];
    const fetcher = vi.fn(async () => new Response(null, { status: 204 }));
    const publisher = createOrganizeosPublisher({
      ...deps,
      client: makeClient(HAPPY_ROWS, statusUpdates),
      fetcher,
    });

    await (
      publisher.publish.mutate as (input: {
        buildId: string;
      }) => Promise<{ success: boolean }>
    )({ buildId: "build-1" });

    // The workflow reports PUBLISHED/FAILED itself once it knows.
    expect(statusUpdates).toEqual([]);
  });

  test("fails with generic copy for a non-service-owned project", async () => {
    const statusUpdates: Array<StatusUpdate> = [];
    const fetcher = vi.fn();
    const publisher = createOrganizeosPublisher({
      ...deps,
      client: makeClient(
        { ...HAPPY_ROWS, User: { email: "me@example.org" } },
        statusUpdates
      ),
      fetcher,
    });
    const result = await (
      publisher.publish.mutate as (input: {
        buildId: string;
      }) => Promise<{ success: boolean; error?: string }>
    )({ buildId: "build-1" });

    expect(result.success).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
    // Nothing will ever report on this build, so it is failed right away.
    expect(statusUpdates).toEqual([
      {
        table: "Build",
        values: { publishStatus: "FAILED" },
        buildId: "build-1",
      },
    ]);
  });

  /** Run a publish against a fetcher, returning the result and status writes. */
  const publishWith = async (fetcher: typeof fetch) => {
    const statusUpdates: Array<StatusUpdate> = [];
    const publisher = createOrganizeosPublisher({
      ...deps,
      client: makeClient(HAPPY_ROWS, statusUpdates),
      fetcher,
    });
    const result = await (
      publisher.publish.mutate as (input: {
        buildId: string;
      }) => Promise<{ success: boolean; error?: string }>
    )({ buildId: "build-1" });
    return { result, statusUpdates };
  };

  test("fails with generic copy when the dispatch is rejected", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { result, statusUpdates } = await publishWith(
      vi.fn(async () => new Response("nope", { status: 401 }))
    );

    expect(result.success).toBe(false);
    // Never leak provider/status detail into user-facing copy.
    expect(JSON.stringify(result)).not.toMatch(/github|401/i);
    expect(statusUpdates.map((update) => update.values)).toEqual([
      { publishStatus: "FAILED" },
    ]);
  });

  // A dispatch GitHub refuses on credentials, a missing repo/workflow or an
  // unacceptable payload refuses the next click identically: "try again" would
  // send the admin round a loop that cannot end.
  test.each([401, 403, 404, 422])(
    "tells the admin a %i is a setup problem, not something to retry",
    async (status) => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      const { result } = await publishWith(
        vi.fn(async () => new Response("nope", { status }))
      );

      expect(result.error).toMatch(/not set up/i);
      expect(result.error).not.toMatch(/try again/i);
    }
  );

  test.each([500, 502, 429])("asks to retry after a %i", async (status) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { result } = await publishWith(
      vi.fn(async () => new Response("nope", { status }))
    );

    expect(result.error).toMatch(/try again/i);
  });

  test("fails the build when the dispatch request never completes", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { result, statusUpdates } = await publishWith(
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      })
    );

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/try again/i);
    // Without this the build sits PENDING until the dialog gives up on it.
    expect(statusUpdates.map((update) => update.values)).toEqual([
      { publishStatus: "FAILED" },
    ]);
  });

  test("refuses a static export build instead of deploying it as the live site", async () => {
    const statusUpdates: Array<StatusUpdate> = [];
    const fetcher = vi.fn();
    const publisher = createOrganizeosPublisher({
      ...deps,
      client: makeClient(HAPPY_ROWS, statusUpdates),
      fetcher,
    });
    const result = await (
      publisher.publish.mutate as (input: {
        buildId: string;
        destination: "static";
      }) => Promise<{ success: boolean; error?: string }>
    )({ buildId: "static-build", destination: "static" });

    expect(result.success).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
    expect(statusUpdates.map((update) => update.values)).toEqual([
      { publishStatus: "FAILED" },
    ]);
  });

  test("still reports the dispatch failure when marking the build fails too", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const client = makeClient(HAPPY_ROWS, [], { failUpdates: true });
    const fetcher = vi.fn(async () => new Response("nope", { status: 500 }));
    const publisher = createOrganizeosPublisher({ ...deps, client, fetcher });

    const result = await (
      publisher.publish.mutate as (input: {
        buildId: string;
      }) => Promise<{ success: boolean; error?: string }>
    )({ buildId: "build-1" });

    expect(result.success).toBe(false);
  });
});

describe("getOrganizeosPublisher", () => {
  const load = async (repo: string | undefined, token: string | undefined) => {
    vi.resetModules();
    vi.doMock("~/env/env.server", () => ({
      default: {
        POSTGREST_URL: "http://test-postgrest",
        POSTGREST_API_KEY: "",
        ORGANIZEOS_PUBLISH_REPO: repo,
        ORGANIZEOS_PUBLISH_GITHUB_TOKEN: token,
      },
    }));
    const module = await import("./organizeos-publisher.server");
    vi.doUnmock("~/env/env.server");
    return module.getOrganizeosPublisher;
  };

  test("is one instance, built when the repo and its token are both set", async () => {
    const get = await load("OrganizeOS-HQ/OrganizeOS-Websites", "gh-token");
    const publisher = get();
    expect(publisher).toBeDefined();
    expect(typeof publisher?.publish.mutate).toBe("function");
    expect(get()).toBe(publisher);
  });

  test("is undefined without the repo or its token", async () => {
    for (const [repo, token] of [
      [undefined, undefined],
      ["OrganizeOS-HQ/OrganizeOS-Websites", undefined],
      [undefined, "gh-token"],
      ["", "gh-token"],
    ]) {
      const get = await load(repo, token);
      expect(get(), `${repo} ${token}`).toBeUndefined();
    }
  });
});

// OrganizeOS fork: an older builder tab still reaches `domain.publish`, which
// dispatches with no targets and so skips the Publish dialog's forms step.
// It refuses a build holding a marked site-form root (builder forms spec
// 7.4.6; plan 2026-11-13-builder-forms-fork-p2, Task 4).
describe("createOrganizeosPublisher: a build with site forms", () => {
  const RELOAD = "Reload the builder to publish.";
  const publishWith = async (
    build: Record<string, unknown>,
    input: { buildId: string; targets?: string[] }
  ) => {
    const statusUpdates: StatusUpdate[] = [];
    const selected: string[] = [];
    const base = makeClient({ ...HAPPY_ROWS, Build: build }, statusUpdates);
    const client = {
      from: (table: string) => {
        const chain = base.from(table);
        return {
          ...chain,
          select: (columns: string) => {
            selected.push(`${table}:${columns}`);
            return chain.select();
          },
        };
      },
    };
    const fetcher = vi.fn(async () => new Response(null, { status: 204 }));
    const publisher = createOrganizeosPublisher({
      client,
      repo: "OrganizeOS-HQ/OrganizeOS-Websites",
      githubToken: "gh-token",
      fetcher,
    });
    const result = await (
      publisher.publish.mutate as (input: {
        buildId: string;
        targets?: string[];
      }) => Promise<{ success: boolean; error?: string }>
    )(input);
    return { result, fetcher, statusUpdates, selected };
  };

  test("an untargeted publish of a build with a marked root refuses and marks the build failed", async () => {
    const { result, fetcher, statusUpdates } = await publishWith(
      { projectId: "proj-1", ...formBuild({ marked: true }) },
      { buildId: "build-1" }
    );
    expect(result).toEqual({ success: false, error: RELOAD });
    expect(fetcher).not.toHaveBeenCalled();
    expect(statusUpdates).toEqual([
      {
        table: "Build",
        values: { publishStatus: "FAILED" },
        buildId: "build-1",
      },
    ]);
  });

  test("an untargeted publish of a build with a marked Join Form refuses", async () => {
    const { result, fetcher } = await publishWith(
      {
        projectId: "proj-1",
        ...formBuild({
          marked: true,
          component: "@organizeos/site-components:JoinForm",
        }),
      },
      { buildId: "build-1" }
    );
    expect(result).toEqual({ success: false, error: RELOAD });
    expect(fetcher).not.toHaveBeenCalled();
  });

  test("a build whose roots are all unmarked dispatches as before", async () => {
    const { result, fetcher } = await publishWith(
      { projectId: "proj-1", ...formBuild({ marked: false }) },
      { buildId: "build-1" }
    );
    expect(result).toEqual({ success: true });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  test("a targeted publish (the dialog's route) never reads the build's instances", async () => {
    const { result, selected } = await publishWith(
      { projectId: "proj-1", ...formBuild({ marked: true }) },
      { buildId: "build-1", targets: ["builtin"] }
    );
    expect(result).toEqual({ success: true });
    expect(selected.some((entry) => entry.includes("instances"))).toBe(false);
  });

  test("a failed read of the build refuses with the same line", async () => {
    const { result, fetcher } = await publishWith(
      { projectId: "proj-1", instances: "{", props: "[]", pages: "{}" },
      { buildId: "build-1" }
    );
    expect(result).toEqual({ success: false, error: RELOAD });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
