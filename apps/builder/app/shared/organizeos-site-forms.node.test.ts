import { describe, expect, test } from "vitest";
import type { Instance, Pages, Prop } from "@webstudio-is/sdk";
import stageTwoStep from "./__fixtures__/forms-door/f5-stage-two-step.json";
import {
  SITE_FORM_PROP,
  agreeFormRoots,
  collectFormRoots,
  formRootComponents,
  type CollectedRoot,
} from "./organizeos-site-forms";

// OrganizeOS fork: the publish step's view of a build's site forms (builder
// forms spec 7.4; plan 2026-11-13-builder-forms-fork-p2, Task 2, P2, P5, P6).
// Only roots marked `siteForm` are collected; an unmarked root (a CRM form,
// the org defaults) publishes as it always has.

const ns = "@organizeos/site-components";
const FORM = "51000000-0000-4000-8000-000000000001";
const OTHER = "52000000-0000-4000-8000-000000000002";

type Spec = {
  id: string;
  component?: string;
  label?: string;
  children?: string[];
};

const build = (
  specs: Spec[],
  props: Array<[string, string, Prop["type"], unknown]>,
  pageRoots: Array<[string, string, boolean?]> = [["Home", "body"]]
) => {
  const instances = new Map<string, Instance>(
    specs.map(({ id, component = "Box", label, children = [] }) => [
      id,
      {
        type: "instance",
        id,
        component,
        ...(label === undefined ? {} : { label }),
        children: children.map((value) => ({ type: "id", value })),
      } as Instance,
    ])
  );
  const propMap = new Map<string, Prop>(
    props.map(([instanceId, name, type, value]) => [
      `${instanceId}:${name}`,
      { id: `${instanceId}:${name}`, instanceId, name, type, value } as Prop,
    ])
  );
  const pages = {
    homePageId: "page-0",
    rootFolderId: "root",
    folders: new Map(),
    pages: new Map(
      pageRoots.map(([name, rootInstanceId, isDraft], index) => [
        `page-${index}`,
        {
          id: `page-${index}`,
          name,
          path: index === 0 ? "" : `/p${index}`,
          title: `"${name}"`,
          rootInstanceId,
          meta: {},
          ...(isDraft === undefined ? {} : { isDraft }),
        },
      ])
    ),
  } as unknown as Pages;
  return { instances, props: propMap, pages };
};

const form = `${ns}:SignupForm`;
const joinForm = `${ns}:JoinForm`;
const field = `${ns}:Field`;

/** A marked root `root` on Home holding Fields with the given keys. */
const oneRoot = (
  keys: string[],
  extra: Array<[string, string, Prop["type"], unknown]> = []
) =>
  build(
    [
      { id: "body", children: ["root"] },
      { id: "root", component: form, children: keys.map((_, i) => `f${i}`) },
      ...keys.map((_, i) => ({ id: `f${i}`, component: field })),
    ],
    [
      ["root", SITE_FORM_PROP, "string", "contact-signup"],
      ["root", "record", "string", FORM],
      ...keys.map(
        (key, i) =>
          [`f${i}`, "field", "string", key] as [
            string,
            string,
            Prop["type"],
            unknown,
          ]
      ),
      ...extra,
    ]
  );

const roots = (result: ReturnType<typeof collectFormRoots>) => {
  if (result.ok === false) {
    throw new Error(`refused: ${result.error}`);
  }
  return result.roots;
};

describe("collectFormRoots", () => {
  test("the form roots are the Signup Form and the Join Form", () => {
    expect([...formRootComponents]).toEqual([form, joinForm]);
    expect(SITE_FORM_PROP).toBe("siteForm");
  });

  // fork PR 3 (plan 2026-11-15-builder-forms-fork-p3, P10)
  test("a marked Join Form is collected in tree order, without its Password Field or Terms line", () => {
    const data = build(
      [
        { id: "body", children: ["join"] },
        { id: "join", component: joinForm, children: ["content"] },
        {
          id: "content",
          children: ["name", "email", "password", "submit", "terms"],
        },
        { id: "name", component: field },
        { id: "email", component: field },
        { id: "password", component: `${ns}:PasswordField`, children: ["pi"] },
        { id: "pi", component: `${ns}:FieldInput` },
        { id: "submit", component: `${ns}:SubmitButton` },
        { id: "terms", component: `${ns}:TermsLine` },
      ],
      [
        ["join", SITE_FORM_PROP, "string", "membership"],
        ["join", "record", "string", FORM],
        ["name", "field", "string", "name"],
        ["name", "required", "boolean", true],
        ["email", "field", "string", "email"],
        ["email", "required", "boolean", true],
        ["pi", "field", "string", "password"],
      ]
    );
    expect(roots(collectFormRoots(data))).toEqual([
      {
        rootId: "join",
        name: "Join Form",
        page: "Home",
        formId: FORM,
        fields: [
          { key: "name", required: true },
          { key: "email", required: true },
        ],
      },
    ]);
  });

  test("a Field keyed password or website under a Join Form is never sent; under a Signup Form the shipped rule holds", () => {
    const data = build(
      [
        { id: "body", children: ["join", "signup"] },
        { id: "join", component: joinForm, children: ["j1", "j2", "j3"] },
        { id: "j1", component: field },
        { id: "j2", component: field },
        { id: "j3", component: field },
        { id: "signup", component: form, children: ["s1", "s2"] },
        { id: "s1", component: field },
        { id: "s2", component: field },
      ],
      [
        ["join", SITE_FORM_PROP, "string", "membership"],
        ["join", "record", "string", FORM],
        ["j1", "field", "string", "email"],
        ["j2", "field", "string", "password"],
        ["j3", "field", "string", "website"],
        ["signup", SITE_FORM_PROP, "string", "contact-signup"],
        ["signup", "record", "string", OTHER],
        ["s1", "field", "string", "email"],
        ["s2", "field", "string", "website"],
      ]
    );
    expect(
      roots(collectFormRoots(data)).map(({ rootId, fields }) => ({
        rootId,
        keys: fields.map((item) => item.key),
      }))
    ).toEqual([
      { rootId: "join", keys: ["email"] },
      { rootId: "signup", keys: ["email", "website"] },
    ]);
  });

  test("an unnamed Join Form's refusal names it Join Form; a Signup Form keeps Signup Form", () => {
    const data = build(
      [
        { id: "body", children: ["join"] },
        { id: "join", component: joinForm, children: ["f0"] },
        { id: "f0", component: field },
      ],
      [
        ["join", SITE_FORM_PROP, "string", "membership"],
        ["join", "record", "string", "not-a-uuid"],
        ["f0", "field", "string", "email"],
      ]
    );
    expect(collectFormRoots(data)).toEqual({
      ok: false,
      error: "no_form",
      name: "Join Form",
      page: "Home",
    });
    const signup = oneRoot(["email"], [["root", "record", "string", "x"]]);
    expect(collectFormRoots(signup)).toMatchObject({ name: "Signup Form" });
  });

  test("a Signup Form beside a Join Form is collected as before, and neither enters the other", () => {
    const data = build(
      [
        { id: "body", children: ["signup", "join"] },
        { id: "signup", component: form, children: ["s0", "nested"] },
        { id: "s0", component: field },
        { id: "nested", component: joinForm, children: ["n0"] },
        { id: "n0", component: field },
        { id: "join", component: joinForm, children: ["j0"] },
        { id: "j0", component: field },
      ],
      [
        ["signup", SITE_FORM_PROP, "string", "contact-signup"],
        ["signup", "record", "string", FORM],
        ["s0", "field", "string", "email"],
        ["n0", "field", "string", "phone"],
        ["join", SITE_FORM_PROP, "string", "membership"],
        ["join", "record", "string", OTHER],
        ["j0", "field", "string", "email"],
      ]
    );
    const collected = roots(collectFormRoots(data));
    expect(collected.map(({ rootId, fields }) => [rootId, fields])).toEqual([
      ["signup", [{ key: "email", required: false }]],
      ["join", [{ key: "email", required: false }]],
    ]);
  });

  test("only roots with a siteForm prop are collected", () => {
    const data = build(
      [
        { id: "body", children: ["crm", "site"] },
        { id: "crm", component: form, children: ["c1"] },
        { id: "c1", component: field },
        { id: "site", component: form, children: ["s1"] },
        { id: "s1", component: field },
      ],
      [
        ["crm", "record", "string", OTHER],
        ["c1", "field", "expression", "$ws$dataSource$x"],
        ["site", SITE_FORM_PROP, "string", "contact-signup"],
        ["site", "record", "string", FORM],
        ["s1", "field", "string", "email"],
      ]
    );
    expect(roots(collectFormRoots(data))).toEqual([
      {
        rootId: "site",
        name: "Signup Form",
        page: "Home",
        formId: FORM,
        fields: [{ key: "email", required: false }],
      },
    ]);
  });

  test("collects Fields in tree order, below nested wrappers, and stops at a nested RSVP Form or form root", () => {
    const data = build(
      [
        { id: "body", children: ["root"] },
        { id: "root", component: form, children: ["wrap", "side"] },
        { id: "wrap", children: ["first", "email"] },
        { id: "first", component: field },
        { id: "email", component: field },
        { id: "side", children: ["message", "rsvp", "inner"] },
        { id: "message", component: field },
        { id: "rsvp", component: `${ns}:RsvpForm`, children: ["guest"] },
        { id: "guest", component: field },
        { id: "inner", component: form, children: ["innerField"] },
        { id: "innerField", component: field },
      ],
      [
        ["root", SITE_FORM_PROP, "string", "contact-form"],
        ["root", "record", "string", FORM],
        ["first", "field", "string", "first_name"],
        ["email", "field", "string", "email"],
        ["message", "field", "string", "message"],
        ["guest", "field", "string", "guest_name"],
        ["innerField", "field", "string", "phone"],
      ]
    );
    expect(
      roots(collectFormRoots(data))[0].fields.map(({ key }) => key)
    ).toEqual(["first_name", "email", "message"]);
  });

  test("a Field's required prop is read, absent is false", () => {
    const data = oneRoot(
      ["email", "phone"],
      [["f0", "required", "boolean", true]]
    );
    expect(roots(collectFormRoots(data))[0].fields).toEqual([
      { key: "email", required: true },
      { key: "phone", required: false },
    ]);
  });

  test("a key on several Fields is sent once, at the first place, required when any is", () => {
    const data = oneRoot(
      ["phone", "email", "phone"],
      [["f2", "required", "boolean", true]]
    );
    expect(roots(collectFormRoots(data))[0].fields).toEqual([
      { key: "phone", required: true },
      { key: "email", required: false },
    ]);
  });

  test.each([
    ["blank", "string", "  "],
    ["an expression", "expression", "$ws$dataSource$abc.id"],
    ["not a UUID", "string", "newsletter"],
    ["a bad version nibble", "string", "51000000-0000-0000-8000-000000000001"],
    ["a bad variant nibble", "string", "51000000-0000-4000-c000-000000000001"],
    ["a number prop", "number", 5],
  ] as const)(
    "a marked root whose record is %s is no_form, naming it and its page",
    (_case, type, value) => {
      const data = build(
        [
          { id: "body", children: ["root"] },
          {
            id: "root",
            component: form,
            label: "Newsletter",
            children: ["f0"],
          },
          { id: "f0", component: field },
        ],
        [
          ["root", SITE_FORM_PROP, "string", "contact-signup"],
          ["root", "record", type, value],
          ["f0", "field", "string", "email"],
        ],
        [["Events", "body"]]
      );
      expect(collectFormRoots(data)).toEqual({
        ok: false,
        error: "no_form",
        name: "Newsletter",
        page: "Events",
      });
    }
  );

  test("a marked root with an expression field is no_field", () => {
    const data = oneRoot(["email"], [["f0", "field", "expression", "$ws$x"]]);
    expect(collectFormRoots(data)).toEqual({
      ok: false,
      error: "no_field",
      name: "Signup Form",
      page: "Home",
    });
  });

  test("a marked root with no Field with a key is no_field", () => {
    expect(collectFormRoots(oneRoot(["  "]))).toMatchObject({
      ok: false,
      error: "no_field",
    });
    expect(collectFormRoots(oneRoot([]))).toMatchObject({
      ok: false,
      error: "no_field",
    });
  });

  test("the record is sent lower-cased", () => {
    const data = oneRoot(
      ["email"],
      [["root", "record", "string", "AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA"]]
    );
    expect(roots(collectFormRoots(data))[0].formId).toBe(
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
    );
  });

  test("drops a key over 60 characters", () => {
    const data = oneRoot(["email", "x".repeat(61), "y".repeat(60)]);
    expect(
      roots(collectFormRoots(data))[0].fields.map(({ key }) => key)
    ).toEqual(["email", "y".repeat(60)]);
  });

  test("more than 50 keys on one root is too_many", () => {
    const keys = Array.from({ length: 51 }, (_, i) => `k${i}`);
    expect(collectFormRoots(oneRoot(keys))).toMatchObject({
      ok: false,
      error: "too_many",
    });
    expect(collectFormRoots(oneRoot(keys.slice(0, 50))).ok).toBe(true);
  });

  test("more than 50 distinct forms is too_many", () => {
    const count = 51;
    const ids = Array.from({ length: count }, (_, i) => `r${i}`);
    const formIdOf = (i: number) =>
      `51000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
    const data = build(
      [
        { id: "body", children: ids },
        ...ids.map((id) => ({ id, component: form, children: [`${id}f`] })),
        ...ids.map((id) => ({ id: `${id}f`, component: field })),
      ],
      ids.flatMap((id, i) => [
        [id, SITE_FORM_PROP, "string", "contact-signup"],
        [id, "record", "string", formIdOf(i)],
        [`${id}f`, "field", "string", "email"],
      ]) as Array<[string, string, Prop["type"], unknown]>
    );
    expect(collectFormRoots(data)).toMatchObject({
      ok: false,
      error: "too_many",
    });
  });

  test("a cycle in children ends the walk", () => {
    const data = build(
      [
        { id: "body", children: ["slot"] },
        { id: "slot", component: "Slot", children: ["root"] },
        { id: "root", component: form, children: ["f0", "slot"] },
        { id: "f0", component: field },
      ],
      [
        ["root", SITE_FORM_PROP, "string", "contact-signup"],
        ["root", "record", "string", FORM],
        ["f0", "field", "string", "email"],
      ]
    );
    expect(roots(collectFormRoots(data))[0].fields).toEqual([
      { key: "email", required: false },
    ]);
  });

  test.each([
    ["blank", "string", ""],
    ["an unknown kind", "string", "newsletter"],
    ["an expression", "expression", "$ws$x"],
    ["a boolean", "boolean", true],
  ] as const)(
    "a siteForm prop that is %s does not mark the root",
    (_case, type, value) => {
      // e.g. "Site form" picked from Properties & attributes +, which writes ""
      const data = oneRoot(
        ["email"],
        [
          ["root", SITE_FORM_PROP, type, value],
          ["root", "record", "expression", "$ws$y"],
        ]
      );
      expect(collectFormRoots(data)).toEqual({ ok: true, roots: [] });
    }
  );

  test.each(["contact-signup", "contact-form", "membership"])(
    "a siteForm of the kind %s marks the root",
    (kind) => {
      const data = oneRoot(
        ["email"],
        [["root", SITE_FORM_PROP, "string", kind]]
      );
      expect(roots(collectFormRoots(data))).toHaveLength(1);
    }
  );

  test("a marked root on a draft page only is not collected: drafts are never published", () => {
    const data = build(
      [
        { id: "body", children: [] },
        { id: "draft-body", children: ["root"] },
        { id: "root", component: form, children: ["f0"] },
        { id: "f0", component: field },
      ],
      [
        ["root", SITE_FORM_PROP, "string", "contact-signup"],
        ["root", "record", "string", FORM],
        ["f0", "field", "string", "email"],
      ],
      [
        ["Home", "body"],
        ["Next", "draft-body", true],
      ]
    );
    expect(collectFormRoots(data)).toEqual({ ok: true, roots: [] });
  });

  test("a root on a draft page and a published one is named with the published page", () => {
    const data = build(
      [
        { id: "draft-body", children: ["slot"] },
        { id: "body", children: ["slot"] },
        { id: "slot", component: "Slot", children: ["root"] },
        { id: "root", component: form, children: ["f0"] },
        { id: "f0", component: field },
      ],
      [
        ["root", SITE_FORM_PROP, "string", "contact-signup"],
        ["root", "record", "string", FORM],
        ["f0", "field", "string", "email"],
      ],
      [
        ["Draft", "draft-body", true],
        ["Home", "body"],
      ]
    );
    expect(roots(collectFormRoots(data))[0].page).toBe("Home");
  });

  test("a marked root on no page (a page template's body) is not collected", () => {
    const data = build(
      [
        { id: "body", children: [] },
        { id: "template-body", children: ["root"] },
        { id: "root", component: form, children: ["f0"] },
        { id: "f0", component: field },
      ],
      [
        ["root", SITE_FORM_PROP, "string", "contact-signup"],
        ["root", "record", "string", FORM],
        ["f0", "field", "string", "email"],
      ]
    );
    expect(collectFormRoots(data)).toEqual({ ok: true, roots: [] });
  });
});

const root = (
  rootId: string,
  formId: string,
  fields: CollectedRoot["fields"]
): CollectedRoot => ({ rootId, name: rootId, page: "Home", formId, fields });

describe("agreeFormRoots", () => {
  const email = { key: "email", required: true };
  const phone = { key: "phone", required: false };

  test("two roots on one form with equal lists give one entry", () => {
    expect(
      agreeFormRoots([
        root("a", FORM, [email, phone]),
        root("b", OTHER, [email]),
        root("c", FORM, [email, phone]),
      ])
    ).toEqual({
      ok: true,
      forms: [
        { formId: FORM, fields: [email, phone] },
        { formId: OTHER, fields: [email] },
      ],
    });
  });

  test("a Join Form and a Signup Form on one form sending different lists are refused, naming both", () => {
    const join = { ...root("join", FORM, [email]), name: "Join Form" };
    const signup = {
      ...root("signup", FORM, [email, phone]),
      name: "Signup Form",
    };
    expect(agreeFormRoots([join, signup])).toEqual({
      ok: false,
      first: join,
      second: signup,
    });
  });

  test.each([
    ["order", [phone, email]],
    ["required", [email, { ...phone, required: true }]],
    ["length", [email]],
  ])(
    "lists differing in %s are refused, first and second in order",
    (_case, fields) => {
      const a = root("a", FORM, [email, phone]);
      const b = root("b", FORM, fields);
      expect(agreeFormRoots([a, b])).toEqual({
        ok: false,
        first: a,
        second: b,
      });
    }
  );
});

// Characterization, written before the two-step forms and passing before and
// after them: a one-step build stages the same bytes.
describe("a one-step build's F5 body", () => {
  test("is byte for byte today's", () => {
    const data = build(
      [
        { id: "body", children: ["root", "join"] },
        { id: "root", component: form, children: ["wrap", "f2"] },
        { id: "wrap", children: ["f0", "f1"] },
        { id: "f0", component: field },
        { id: "f1", component: field },
        { id: "f2", component: field },
        { id: "join", component: joinForm, children: ["j0", "j1"] },
        { id: "j0", component: field },
        { id: "j1", component: field },
      ],
      [
        ["root", SITE_FORM_PROP, "string", "contact-signup"],
        ["root", "record", "string", FORM],
        ["f0", "field", "string", "first_name"],
        ["f1", "field", "string", "email"],
        ["f1", "required", "boolean", true],
        ["f2", "field", "string", "phone"],
        ["join", SITE_FORM_PROP, "string", "membership"],
        ["join", "record", "string", OTHER],
        ["j0", "field", "string", "name"],
        ["j0", "required", "boolean", true],
        ["j1", "field", "string", "email"],
      ]
    );
    const agreed = agreeFormRoots(roots(collectFormRoots(data)));
    if (agreed.ok === false) {
      throw new Error("refused");
    }
    expect(JSON.stringify({ forms: agreed.forms })).toBe(
      `{"forms":[{"formId":"${FORM}","fields":[{"key":"first_name","required":false},{"key":"email","required":true},{"key":"phone","required":false}]},{"formId":"${OTHER}","fields":[{"key":"name","required":true},{"key":"email","required":false}]}]}`
    );
  });
});

// Two-step forms: a Field under a step-2 Form Step is sent with `step: 2`
// (two-step forms spec 5 and 8; plan 2026-12-16 Fork 1, P16, F8).
describe("steps", () => {
  const formStep = `${ns}:FormStep`;
  /** A marked root with Form Steps 1 and 2, each holding Fields. */
  const twoStep = (
    one: string[],
    two: string[],
    {
      stepTwoValue = ["number", 2] as [Prop["type"], unknown],
      extra = [] as Array<[string, string, Prop["type"], unknown]>,
    } = {}
  ) =>
    build(
      [
        { id: "body", children: ["root"] },
        { id: "root", component: form, children: ["content"] },
        { id: "content", children: ["s1", "s2"] },
        { id: "s1", component: formStep, children: one.map((_, i) => `a${i}`) },
        { id: "s2", component: formStep, children: two.map((_, i) => `b${i}`) },
        ...one.map((_, i) => ({ id: `a${i}`, component: field })),
        ...two.map((_, i) => ({ id: `b${i}`, component: field })),
      ],
      [
        ["root", SITE_FORM_PROP, "string", "contact-signup"],
        ["root", "record", "string", FORM],
        ["s1", "step", "number", 1],
        ["s2", "step", stepTwoValue[0], stepTwoValue[1]],
        ...one.map(
          (key, i) =>
            [`a${i}`, "field", "string", key] as [
              string,
              string,
              Prop["type"],
              unknown,
            ]
        ),
        ...two.map(
          (key, i) =>
            [`b${i}`, "field", "string", key] as [
              string,
              string,
              Prop["type"],
              unknown,
            ]
        ),
        ...extra,
      ]
    );

  test("email and first name on step 1 and phone on step 2 stage the fixture's body, without its step 1", () => {
    const data = twoStep(["email", "first_name"], ["phone"], {
      extra: [["a0", "required", "boolean", true]],
    });
    const agreed = agreeFormRoots(roots(collectFormRoots(data)));
    if (agreed.ok === false) {
      throw new Error("refused");
    }
    const expected = structuredClone(stageTwoStep.request.body);
    for (const item of expected.forms[0].fields as Array<{ step?: number }>) {
      if (item.step === 1) {
        delete item.step;
      }
    }
    expect(JSON.stringify({ forms: agreed.forms })).toBe(
      JSON.stringify(expected)
    );
  });

  test("a key on both steps is step 1, wherever it comes first", () => {
    expect(
      roots(collectFormRoots(twoStep(["email"], ["phone", "email"])))[0].fields
    ).toEqual([
      { key: "email", required: false },
      { key: "phone", required: false, step: 2 },
    ]);
    const data = build(
      [
        { id: "body", children: ["root"] },
        { id: "root", component: form, children: ["s2", "s1"] },
        { id: "s2", component: formStep, children: ["b0"] },
        { id: "s1", component: formStep, children: ["a0"] },
        { id: "b0", component: field },
        { id: "a0", component: field },
      ],
      [
        ["root", SITE_FORM_PROP, "string", "contact-signup"],
        ["root", "record", "string", FORM],
        ["s2", "step", "number", 2],
        ["b0", "field", "string", "phone"],
        ["a0", "field", "string", "phone"],
      ]
    );
    expect(roots(collectFormRoots(data))[0].fields).toEqual([
      { key: "phone", required: false },
    ]);
  });

  test("a Field outside any Form Step is step 1", () => {
    const data = build(
      [
        { id: "body", children: ["root"] },
        { id: "root", component: form, children: ["f0", "s2"] },
        { id: "f0", component: field },
        { id: "s2", component: formStep, children: ["b0"] },
        { id: "b0", component: field },
      ],
      [
        ["root", SITE_FORM_PROP, "string", "contact-signup"],
        ["root", "record", "string", FORM],
        ["s2", "step", "number", 2],
        ["f0", "field", "string", "email"],
        ["b0", "field", "string", "phone"],
      ]
    );
    expect(roots(collectFormRoots(data))[0].fields).toEqual([
      { key: "email", required: false },
      { key: "phone", required: false, step: 2 },
    ]);
  });

  test.each([
    ["the string 2", ["string", "2"]],
    ["an expression", ["expression", "2"]],
    ["the number 3", ["number", 3]],
  ] as Array<[string, [Prop["type"], unknown]]>)(
    "a Form Step whose step is %s is step 1",
    (_case, stepTwoValue) => {
      expect(
        roots(
          collectFormRoots(twoStep(["email"], ["phone"], { stepTwoValue }))
        )[0].fields
      ).toEqual([
        { key: "email", required: false },
        { key: "phone", required: false },
      ]);
    }
  );

  test("the nearest Form Step decides", () => {
    const data = build(
      [
        { id: "body", children: ["root"] },
        { id: "root", component: form, children: ["s2"] },
        { id: "s2", component: formStep, children: ["s1"] },
        { id: "s1", component: formStep, children: ["f0"] },
        { id: "f0", component: field },
      ],
      [
        ["root", SITE_FORM_PROP, "string", "contact-signup"],
        ["root", "record", "string", FORM],
        ["s2", "step", "number", 2],
        ["s1", "step", "number", 1],
        ["f0", "field", "string", "phone"],
      ]
    );
    expect(roots(collectFormRoots(data))[0].fields).toEqual([
      { key: "phone", required: false },
    ]);
  });

  test("two roots on one form that differ only in steps share a form", () => {
    const email = { key: "email", required: true };
    const a = root("a", FORM, [email, { key: "phone", required: false }]);
    const b = root("b", FORM, [
      email,
      { key: "phone", required: false, step: 2 },
    ]);
    expect(agreeFormRoots([a, b])).toEqual({ ok: false, first: a, second: b });
  });
});
