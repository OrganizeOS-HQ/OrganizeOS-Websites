import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { renderTemplate } from "@webstudio-is/template";
import { meta as formStepMeta } from "./form-step.ws";
import { formStepTemplate, stepNoteTemplate } from "./form-step.template";

const srcDir = fileURLToPath(new URL("..", import.meta.url));

test.each([1, 2] as const)("renders one Form Step %i, labelled", (step) => {
  const fragment = renderTemplate(formStepTemplate(step));
  expect(fragment.instances).toEqual([
    {
      type: "instance",
      id: fragment.children[0].value,
      component: "@organizeos/site-components:FormStep",
      label: `Step ${step}`,
      children: [],
    },
  ]);
  expect(
    fragment.props.map(({ name, type, value }) => ({ name, type, value }))
  ).toEqual([{ name: "step", type: "number", value: step }]);
  expect(fragment.styles).toEqual([]);
});

test("the step note is one labelled paragraph that does not name the button", () => {
  const fragment = renderTemplate(stepNoteTemplate());
  expect(fragment.instances).toEqual([
    {
      type: "instance",
      id: fragment.children[0].value,
      component: "ws:element",
      tag: "p",
      label: "Step note",
      children: [
        {
          type: "text",
          value: "Your email is saved when you continue.",
          placeholder: true,
        },
      ],
    },
  ]);
  expect(fragment.props).toEqual([]);
});

test("its preset style is display: contents", () => {
  expect(formStepMeta.presetStyle).toEqual({
    div: [
      { property: "display", value: { type: "keyword", value: "contents" } },
    ],
  });
});

// The published entry's import closure, by relative specifier
const closureOf = (entry: string) => {
  const seen = new Set<string>();
  const stack = [entry];
  while (stack.length > 0) {
    const file = stack.pop() as string;
    if (seen.has(file)) {
      continue;
    }
    seen.add(file);
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(/from\s+"(\.{1,2}\/[^"]+)"/g)) {
      const base = join(dirname(file), match[1]);
      for (const candidate of [`${base}.ts`, `${base}.tsx`]) {
        try {
          readFileSync(candidate);
          stack.push(candidate);
          break;
        } catch {
          // not this extension
        }
      }
    }
  }
  return [...seen];
};

test("the package's published entry does not import the template", () => {
  const closure = closureOf(join(srcDir, "components.ts"));
  expect(closure).toContain(join(srcDir, "form", "form-step.tsx"));
  expect(closure.filter((file) => file.includes(".template"))).toEqual([]);
});
