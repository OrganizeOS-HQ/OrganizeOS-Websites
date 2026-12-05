import { expect, test } from "vitest";
import type { Instance } from "@webstudio-is/sdk";
import { renderTemplate } from "@webstudio-is/template";
import { toValue } from "@webstudio-is/css-engine";
import {
  passwordFieldTemplate,
  termsLineTemplate,
} from "./join-parts.template";

const namespace = "@organizeos/site-components";

const readPart = (template: JSX.Element) => {
  const fragment = renderTemplate(template);
  const byId = new Map(fragment.instances.map((item) => [item.id, item]));
  const root = byId.get(fragment.children[0].value as string) as Instance;
  const childrenOf = (instance: Instance) =>
    instance.children.flatMap((child) =>
      child.type === "id" ? [byId.get(child.value) as Instance] : []
    );
  const tokensOf = (instance: Instance) =>
    (
      fragment.styleSourceSelections.find(
        (selection) => selection.instanceId === instance.id
      )?.values ?? []
    ).flatMap((id) => {
      const source = fragment.styleSources.find((item) => item.id === id);
      return source?.type === "token" ? [source.name] : [];
    });
  const localStylesOf = (instance: Instance) => {
    const selected = new Set(
      fragment.styleSourceSelections.find(
        (selection) => selection.instanceId === instance.id
      )?.values
    );
    return Object.fromEntries(
      fragment.styles
        .filter(
          (decl) =>
            selected.has(decl.styleSourceId) &&
            fragment.styleSources.some(
              (source) =>
                source.id === decl.styleSourceId && source.type === "local"
            )
        )
        .map((decl) => [decl.property, toValue(decl.value)])
    );
  };
  return { fragment, root, childrenOf, tokensOf, localStylesOf };
};

test("the Password Field part: one Password Field with its Label, Input and Message, in the form tokens", () => {
  const part = readPart(passwordFieldTemplate());
  expect(part.fragment.children).toHaveLength(1);
  expect(part.root.component).toBe(`${namespace}:PasswordField`);
  expect(part.root.label).toBe("Password");
  expect(part.tokensOf(part.root)).toEqual(["OS Field"]);
  const [label, input, message] = part.childrenOf(part.root);
  expect([label, input, message].map((instance) => instance.component)).toEqual(
    [
      `${namespace}:FieldLabel`,
      `${namespace}:FieldInput`,
      `${namespace}:FieldMessage`,
    ]
  );
  expect(label.children).toEqual([
    { type: "text", value: "Password", placeholder: true },
  ]);
  expect(part.tokensOf(input)).toEqual(["OS Input"]);
  expect(part.localStylesOf(input)).toMatchObject({ minHeight: "44px" });
  expect(part.tokensOf(message)).toEqual(["OS Message"]);
  // no field prop: nothing points it at another field
  expect(part.fragment.props).toEqual([]);
});

test("the Terms line part: one Terms line alone, with no children and no props", () => {
  const part = readPart(termsLineTemplate());
  expect(part.fragment.children).toHaveLength(1);
  expect(part.fragment.instances).toHaveLength(1);
  expect(part.root.component).toBe(`${namespace}:TermsLine`);
  expect(part.root.label).toBe("Terms");
  expect(part.root.children).toEqual([]);
  expect(part.fragment.props).toEqual([]);
  expect(part.tokensOf(part.root)).toEqual(["OS Form Intro"]);
  expect(part.localStylesOf(part.root)).toMatchObject({ flexBasis: "100%" });
});

test("each call is a tree of its own", () => {
  expect(passwordFieldTemplate()).not.toBe(passwordFieldTemplate());
  expect(renderTemplate(passwordFieldTemplate())).toEqual(
    renderTemplate(passwordFieldTemplate())
  );
});
