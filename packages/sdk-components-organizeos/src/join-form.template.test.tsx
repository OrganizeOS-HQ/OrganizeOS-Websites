import { describe, expect, test } from "vitest";
import {
  encodeDataSourceVariable,
  type Instance,
  type WebstudioFragment,
} from "@webstudio-is/sdk";
import { showAttribute } from "@webstudio-is/react-sdk";
import { renderTemplate, ws } from "@webstudio-is/template";
import { toValue } from "@webstudio-is/css-engine";
import * as metas from "./metas";
import { joinFormCardTemplate, meta } from "./join-form.template";
import {
  passwordFieldTemplate,
  termsLineTemplate,
} from "./join/join-parts.template";

const namespace = "@organizeos/site-components";

const read = (fragment: WebstudioFragment) => {
  const getInstance = (id: string) => {
    const instance = fragment.instances.find((item) => item.id === id);
    if (instance === undefined) {
      throw new Error(`no instance ${id}`);
    }
    return instance;
  };
  const childInstances = (instance: Instance) =>
    instance.children.flatMap((child) =>
      child.type === "id" ? [getInstance(child.value)] : []
    );
  const propsOf = (instance: Instance) =>
    fragment.props.filter((prop) => prop.instanceId === instance.id);
  const propOf = (instance: Instance, name: string) =>
    propsOf(instance).find((prop) => prop.name === name)?.value;
  const selectedOf = (instance: Instance) =>
    fragment.styleSourceSelections.find(
      (selection) => selection.instanceId === instance.id
    )?.values ?? [];
  const localStylesOf = (instance: Instance) => {
    const sources = new Set(selectedOf(instance));
    return Object.fromEntries(
      fragment.styles
        .filter(
          (decl) =>
            sources.has(decl.styleSourceId) &&
            fragment.styleSources.some(
              (source) =>
                source.id === decl.styleSourceId && source.type === "local"
            )
        )
        .map((decl) => [decl.property, toValue(decl.value)])
    );
  };
  const tokensOf = (instance: Instance) =>
    selectedOf(instance).flatMap((id) => {
      const source = fragment.styleSources.find((item) => item.id === id);
      return source?.type === "token" ? [source.name] : [];
    });
  const textOf = (instance: Instance) =>
    instance.children.flatMap((child) =>
      child.type === "text" ? [child.value] : []
    );
  const root = getInstance(fragment.children[0].value);
  return {
    fragment,
    root,
    getInstance,
    childInstances,
    propsOf,
    propOf,
    localStylesOf,
    tokensOf,
    textOf,
  };
};

const card = read(renderTemplate(meta.template));
const [heading, intro, content, ...boxes] = card.childInstances(card.root);
const contentParts = card.childInstances(content);
const fields = contentParts.filter(
  (instance) => instance.component === `${namespace}:Field`
);
const passwordField = contentParts.find(
  (instance) => instance.component === `${namespace}:PasswordField`
);
const termsLine = contentParts.find(
  (instance) => instance.component === `${namespace}:TermsLine`
);
const button = contentParts.find(
  (instance) => instance.component === `${namespace}:SubmitButton`
);
const [formState] = card.fragment.dataSources;
const is = (state: string) =>
  `${encodeDataSourceVariable(formState.id)} === '${state}'`;

describe("the Member signup card", () => {
  test("is a Join Form wearing OS Form Card, labelled Member signup, with a heading and an Intro", () => {
    expect(card.root.component).toBe(`${namespace}:JoinForm`);
    expect(card.root.label).toBe("Member signup");
    expect(card.tokensOf(card.root)).toEqual(["OS Form Card"]);
    expect(card.localStylesOf(card.root)).toMatchObject({
      display: "flex",
      flexDirection: "column",
      rowGap: "16px",
      columnGap: "16px",
    });
    expect(heading.tag).toBe("h2");
    expect(card.tokensOf(heading)).toEqual(["OS Form Heading"]);
    expect(card.textOf(heading)).toEqual(["Become a member"]);
    expect(intro.label).toBe("Intro");
    expect(card.tokensOf(intro)).toEqual(["OS Form Intro"]);
    expect(card.textOf(intro)).toEqual(["Join us."]);
  });

  test("binds state and onStateChange to its formState, and leaves data and record unbound", () => {
    expect(formState).toMatchObject({
      type: "variable",
      name: "formState",
      scopeInstanceId: card.root.id,
      value: { type: "string", value: "initial" },
    });
    expect(card.propOf(card.root, "state")).toBe(
      encodeDataSourceVariable(formState.id)
    );
    const onStateChange = card
      .propsOf(card.root)
      .find((prop) => prop.name === "onStateChange");
    expect(onStateChange?.type).toBe("action");
    expect(card.propOf(card.root, "data")).toBeUndefined();
    expect(card.propOf(card.root, "record")).toBeUndefined();
    expect(card.propOf(card.root, "siteForm")).toBeUndefined();
  });

  test("Form Content holds Full name, Email and Password, then the Error box, the Submit Button Join and the Terms line", () => {
    expect(content.label).toBe("Form Content");
    expect(card.propOf(content, showAttribute)).toBe(
      `${is("initial")} || ${is("submitting")} || ${is("error")}`
    );
    expect(card.localStylesOf(content)).toMatchObject({
      display: "flex",
      flexWrap: "wrap",
      rowGap: "12px",
      columnGap: "12px",
    });
    expect(
      contentParts.map((instance) =>
        instance.component === `${namespace}:Field`
          ? `Field:${card.propOf(instance, "field")}`
          : (instance.label ?? instance.component)
      )
    ).toEqual([
      "Field:name",
      "Field:email",
      "Password",
      "Error",
      `${namespace}:SubmitButton`,
      "Terms",
    ]);
    const error = contentParts[3];
    expect(card.propOf(error, showAttribute)).toBe(is("error"));
    expect(card.tokensOf(error)).toEqual(["OS Error Message"]);
    expect(card.textOf(error)).toEqual([
      "Something went wrong. Please try again.",
    ]);
  });

  test("Full name and Email carry their type and required: true, as a site form's Fields", () => {
    expect(
      fields.map((field) => [
        card.propOf(field, "field"),
        card.propOf(field, "fieldType"),
        card.propOf(field, "required"),
        field.label,
      ])
    ).toEqual([
      ["name", "text", true, "Full name"],
      ["email", "email", true, "Email"],
    ]);
    for (const field of fields) {
      expect(card.localStylesOf(field)).toMatchObject({
        flexGrow: "1",
        flexShrink: "1",
        flexBasis: "100%",
      });
    }
  });

  test("the Password Field takes the full row, and the Terms line the full basis", () => {
    expect(passwordField).toBeDefined();
    expect(passwordField?.label).toBe("Password");
    expect(card.localStylesOf(passwordField as Instance)).toMatchObject({
      flexGrow: "1",
      flexShrink: "1",
      flexBasis: "100%",
    });
    expect(termsLine).toBeDefined();
    expect(card.localStylesOf(termsLine as Instance)).toMatchObject({
      flexBasis: "100%",
    });
    // no children and no props of its own
    expect(termsLine?.children).toEqual([]);
    expect(card.propsOf(termsLine as Instance)).toEqual([]);
    expect(card.propsOf(passwordField as Instance)).toEqual([]);
  });

  test("every input, the Password's included, is at least 44px tall and 8px round", () => {
    const inputs = [...fields, passwordField as Instance].map((field) =>
      card
        .childInstances(field)
        .find((instance) => instance.component === `${namespace}:FieldInput`)
    );
    expect(inputs).toHaveLength(3);
    for (const input of inputs) {
      expect(input).toBeDefined();
      const styles = card.localStylesOf(input as Instance);
      expect(styles).toMatchObject({
        minHeight: "44px",
        borderTopLeftRadius: "8px",
        borderBottomRightRadius: "8px",
      });
      expect(styles.borderTopColor).toBe(
        "color-mix(in srgb,var(--text, #18181b) 70%,var(--base, #ffffff))"
      );
      expect(card.tokensOf(input as Instance)).toEqual(["OS Input"]);
    }
  });

  test("the Submit Button reads Join, full width and 48px tall", () => {
    expect(button).toBeDefined();
    expect(card.tokensOf(button as Instance)).toEqual(["OS Button"]);
    expect(card.localStylesOf(button as Instance)).toMatchObject({
      width: "100%",
      minHeight: "48px",
    });
    expect(card.textOf(button as Instance)).toEqual(["Join"]);
  });

  test("the state boxes: Check your email, Invite only and Unavailable, each on its own state", () => {
    expect(
      boxes.map((box) => [
        box.label,
        card.propOf(box, showAttribute),
        card.textOf(box)[0],
        card.tokensOf(box),
      ])
    ).toEqual([
      [
        "Check your email",
        is("confirm-email"),
        "Check your email to finish joining.",
        ["OS Success Message"],
      ],
      [
        "Invite only",
        is("invite-only"),
        "This organization takes new members by invitation only.",
        ["OS Error Message"],
      ],
      [
        "Unavailable",
        is("unavailable"),
        "Joining is not available right now.",
        ["OS Error Message"],
      ],
    ]);
  });

  test("its states are the Join Form's", () => {
    const shown = new Set(
      card.fragment.props.flatMap((prop) =>
        prop.name === showAttribute && typeof prop.value === "string"
          ? [...prop.value.matchAll(/'([a-z-]+)'/g)].map((match) => match[1])
          : []
      )
    );
    expect(shown.size).toBeGreaterThan(0);
    const stateProp = metas.JoinForm.props?.state;
    const options =
      stateProp !== undefined && "options" in stateProp
        ? stateProp.options
        : [];
    for (const state of shown) {
      expect(options).toContain(state);
    }
  });

  test("every state a token styles is a state its component's meta lists", () => {
    const metasByComponent = new Map(
      Object.entries(metas).map(([name, item]) => [
        `${namespace}:${name}`,
        item,
      ])
    );
    for (const selection of card.fragment.styleSourceSelections) {
      const instance = card.getInstance(selection.instanceId);
      const selectors = new Set(
        metasByComponent
          .get(instance.component)
          ?.states?.map((state) => state.selector)
      );
      for (const style of card.fragment.styles) {
        if (
          selection.values.includes(style.styleSourceId) &&
          style.state?.startsWith("[")
        ) {
          expect(selectors, instance.component).toContain(style.state);
        }
      }
    }
  });

  test("the Password Field part equals the template's, and the Terms line part too", () => {
    const strip = (fragment: WebstudioFragment) => JSON.stringify(fragment);
    const inCard = renderTemplate(
      <ws.element ws:tag="div">{joinFormCardTemplate()}</ws.element>
    );
    const passwordPart = strip(renderTemplate(passwordFieldTemplate()));
    const termsPart = strip(renderTemplate(termsLineTemplate()));
    const cardRead = read(inCard);
    const [cardRoot] = cardRead.childInstances(cardRead.root);
    const [, , cardContent] = cardRead.childInstances(cardRoot);
    const parts = cardRead.childInstances(cardContent);
    const rendered = (component: string) => {
      const instance = parts.find((item) => item.component === component);
      if (instance === undefined) {
        throw new Error(`no ${component}`);
      }
      return instance;
    };
    // the same tree: the same components, labels, props, tokens and styles
    const shapeOf = (fragment: WebstudioFragment, rootId: string) => {
      const reader = read({
        ...fragment,
        children: [{ type: "id", value: rootId }],
      });
      const walk = (instance: Instance): unknown => ({
        component: instance.component,
        label: instance.label,
        props: reader
          .propsOf(instance)
          .map((prop) => [prop.name, prop.type, prop.value]),
        tokens: reader.tokensOf(instance),
        styles: reader.localStylesOf(instance),
        text: reader.textOf(instance),
        children: reader.childInstances(instance).map(walk),
      });
      return walk(reader.root);
    };
    const passwordFragment = JSON.parse(passwordPart) as WebstudioFragment;
    const termsFragment = JSON.parse(termsPart) as WebstudioFragment;
    expect(shapeOf(inCard, rendered(`${namespace}:PasswordField`).id)).toEqual(
      shapeOf(passwordFragment, passwordFragment.children[0].value as string)
    );
    expect(shapeOf(inCard, rendered(`${namespace}:TermsLine`).id)).toEqual(
      shapeOf(termsFragment, termsFragment.children[0].value as string)
    );
  });

  test("a factory: each call renders the same tree", () => {
    expect(renderTemplate(joinFormCardTemplate())).toEqual(
      renderTemplate(joinFormCardTemplate())
    );
  });

  test("the template carries no password value", () => {
    const json = JSON.stringify(card.fragment);
    expect(json).not.toMatch(/"name":"(value|defaultValue)"/);
  });
});
