// R2, Task 9 (T3, F5; D15's third bullet; U1, U2): with a rule node-selected,
// Block type, the list buttons, Link, Divider and Image act as at a collapsed
// caret directly after the rule (its twin caret), in one update: one
// onChange, one undo step that restores the state before with the rule
// selected, a redo equal to the write. Each cell also runs the command at
// the twin caret placed in the same run and asserts the same result (Step
// 3). The rules at the root and in a quote here (several rules selected
// included, U2); the lined containers in
// `rich-text-decorator-toolbar-lined.test.tsx`, images and figures in
// `rich-text-decorator-toolbar-images.test.tsx`.
import { describe, expect, test } from "vitest";
import { TOOLBAR_CELLS } from "./rich-text-decorator-cells-toolbar";
import {
  containerOf,
  fileOf,
  selectName,
  selectStep,
  toolbarCellTest,
  toolbarCellTitle,
  twinStep,
} from "./rich-text-decorator-cells-toolbar-places";
import { caretKey, mount } from "./rich-text-line-test-kit";
import { fieldContainer } from "./rich-text-test-harness";

describe("T3: the toolbar with a rule node-selected acts at its twin caret", () => {
  for (const cell of TOOLBAR_CELLS.filter(
    (each) => fileOf(each.container) === "rules"
  )) {
    test(toolbarCellTitle(cell), () => toolbarCellTest(cell));
  }
});

describe("T3: the toolbar's state at a node selection is its twin caret's", () => {
  const linkDisabled = () =>
    fieldContainer()!
      .querySelector<HTMLButtonElement>('button[aria-label="Link"]')!
      .hasAttribute("disabled");
  const row = containerOf("rule in root, beside code");

  test("control: Link is disabled at the twin caret in a code block", async () => {
    await mount(row.stored);
    await twinStep(row.twin)();
    expect(linkDisabled(), "Link disabled").toBe(true);
  });

  for (const select of row.selects) {
    // an arrow from a code block's text leaves the toolbar its state there,
    // so those routes are controls; a press is T3's
    const by = "press" in select ? "T3" : "control";
    test(`${by}: Link is disabled with a rule selected before a code block, ${selectName(select)}`, async () => {
      await mount(row.stored);
      await selectStep(select)();
      expect(caretKey(), "a node selection").toBe("node:horizontalrule");
      expect(linkDisabled(), "Link disabled").toBe(true);
    });
  }
});
