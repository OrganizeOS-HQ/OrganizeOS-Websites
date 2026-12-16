// R2, Task 10: a paste over a selected rule in every container (C15, T37.1),
// several rules selected (U2), a rule with no text place after it and a
// caret with no text place (U1), a plain-text paste over a rule between two
// lists (U7), an HTML paste with a rule selected among a quote's paragraphs
// (U9), and a paste with an image or a figure selected (D15). Every cell
// goes through `expectEdit`; a paste that writes nothing also makes no undo
// step. A cell `<base>` already meets is titled a control.
import { describe, expect, test } from "vitest";
import { act } from "react-dom/test-utils";
import { userEvent } from "@vitest/browser/context";
import {
  at,
  backspace,
  caretKey,
  expectEdit,
  pasteFiles,
  pasteHtml,
  pasteText,
  type Step,
  then,
} from "./rich-text-line-test-kit";
import { undoDepth } from "./rich-text-line-test-kit-branch";
import { editable, editorOf, settle } from "./rich-text-test-harness";
import {
  C15_CELLS,
  CARET_CELLS,
  FIGURE_CELLS,
  IMAGE_CELLS,
  NO_TEXT_PLACE_CELLS,
  type PasteCell,
  type PasteName,
  RULE_CONTROL_CELLS,
  type Select,
  SEVERAL_CELLS,
  U9_CELLS,
} from "./rich-text-decorator-cells-paste";

/**
 * The time a press holds the button down, in ms. A person's press holds it
 * for longer than this, so the page's selection change from the button
 * going down is delivered before the button comes up, as it is for a person.
 */
const PRESS_HOLD = 100;

/** A real press on the `nth` rule, held as a person holds it. */
const pressRule =
  (nth: number, shift: boolean): Step =>
  async () => {
    const rule = editable()!.querySelectorAll<HTMLElement>("hr")[nth];
    expect(rule, "a rule").toBeDefined();
    if (shift) {
      await userEvent.keyboard("{Shift>}");
    }
    await userEvent.click(rule, { delay: PRESS_HOLD } as never);
    if (shift) {
      await userEvent.keyboard("{/Shift}");
    }
    await settle();
  };

/** A click in `word`, then `key` until a node is selected. */
const arrowOnto =
  (word: string, offset: number | undefined, key: string): Step =>
  async () => {
    await at(word, offset)();
    for (let step = 0; step < 3; step += 1) {
      await userEvent.keyboard(`{${key}}`);
      await settle();
      if (caretKey().startsWith("node:")) {
        return;
      }
    }
  };

/** `editor.focus()`, the call the toolbar makes, on the mounted field. */
const focusByCode: Step = async () => {
  await act(async () => {
    editorOf()!.focus();
  });
  await settle();
};

const placeOf = (select: Select): Step => {
  if ("press" in select) {
    return then(...select.press.map((nth, index) => pressRule(nth, index > 0)));
  }
  if ("arrow" in select) {
    return arrowOnto(...select.arrow);
  }
  return select.route === "focus"
    ? focusByCode
    : then(pressRule(select.rule ?? 0, false), backspace);
};

const PASTES: Record<PasteName, Step> = {
  "plain one line": pasteText("Aq"),
  "plain three lines": pasteText("Aq\nBq\nCq"),
  "HTML one paragraph": pasteHtml("<p>Hq</p>", "Hq"),
  "files only": pasteFiles,
  empty: pasteText(""),
};

/** The place's own check: the selection it left. */
const expectPlaced =
  (placed: string): Step =>
  async () => {
    expect(caretKey(), "the selection the place left").toBe(placed);
  };

/** A paste that writes nothing makes no undo step. */
const noStepWhenNothing =
  (cell: PasteCell, action: Step): Step =>
  async () => {
    if (cell.write !== null) {
      await action();
      return;
    }
    const depth = undoDepth();
    await action();
    expect(undoDepth(), "no undo step").toEqual(depth);
  };

const titleOf = (cell: PasteCell) =>
  `${cell.by === "control" ? "control: " : ""}${cell.name}, ${cell.paste}${
    cell.by === "control" ? "" : ` (${cell.by})`
  }`;

const run = (cells: PasteCell[]) => {
  for (const cell of cells) {
    test(titleOf(cell), async () => {
      await expectEdit({
        stored: cell.stored,
        place: then(placeOf(cell.select), expectPlaced(cell.placed)),
        placeWrites: cell.placeWrites,
        action: noStepWhenNothing(cell, PASTES[cell.paste]),
        write: cell.write,
        caret: cell.caret,
        fixedPoint: cell.fixedPoint,
        source: cell.by,
      });
    });
  }
};

describe("C15, T37.1: a plain-text paste over a selected rule in ordinary content", () => {
  run(C15_CELLS);
});

describe("U2: a plain-text paste with several rules selected", () => {
  run(SEVERAL_CELLS);
});

describe("U1: a plain-text paste over a rule with no text place after it", () => {
  run(NO_TEXT_PLACE_CELLS);
});

describe("controls: an HTML paste and a paste of nothing over a selected rule", () => {
  run(RULE_CONTROL_CELLS);
});

describe("U9: an HTML paste with a rule selected among a quote's paragraphs", () => {
  run(U9_CELLS);
});

describe("D15: a paste with an image selected", () => {
  run(IMAGE_CELLS);
});

describe("D15, U1: a paste with a figure selected", () => {
  run(FIGURE_CELLS);
});

describe("U1: a paste at a caret with no text place", () => {
  run(CARET_CELLS);
});
