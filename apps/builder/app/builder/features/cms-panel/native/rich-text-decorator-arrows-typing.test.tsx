// R2, Task 11, Step 5: typed and composed text with a rule node-selected
// (D15, K8, T81.4, U1, U2). A letter by key, `beforeinput` insertText with no
// keydown, and a composition started more and less than 30 ms after the
// last keydown land at the twin caret and the rule stays; one undo restores
// the state before, the rule selected; a Backspace pressed after the
// composition removes a composed character and not the rule; a cancelled
// composition leaves both history stacks as they were (F12). With an image
// or a figure selected, typed and composed text are `<base>`'s (controls).
// Every cell goes through `expectEdit`; a cell `<base>` already meets is
// titled a control.
import { describe, expect, test } from "vitest";
import { act } from "react-dom/test-utils";
import { userEvent } from "@vitest/browser/context";
import {
  at,
  caretKey,
  expectEdit,
  ime,
  imeCancel,
  keys,
  letter,
  mount,
  quiet,
  short,
  type Step,
  then,
} from "./rich-text-line-test-kit";
import { editable, lastHtml, settle } from "./rich-text-test-harness";
import {
  IMAGE_TYPING_CELLS,
  type TypingCell,
  TYPING_CELLS,
} from "./rich-text-decorator-cells-arrows";

/**
 * The time a press holds the button down, in ms. A person's press holds it
 * for longer than this, so the page's selection change from the button
 * going down is delivered before the button comes up, as it is for a person.
 */
const PRESS_HOLD = 100;

const pressRule =
  (nth = 0, shift = false): Step =>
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

const expectCaret =
  (caret: string): Step =>
  async () => {
    expect(caretKey(), "the selection the place left").toBe(caret);
  };

const selectionOf = (cell: TypingCell): Step => {
  const { select } = cell;
  if (select.by === "press") {
    return then(
      pressRule(select.nth ?? 0),
      ...(select.shiftPress === undefined
        ? []
        : [pressRule(select.shiftPress, true)]),
      expectCaret(
        select.shiftPress === undefined
          ? "node:horizontalrule"
          : "node:horizontalrule,horizontalrule"
      )
    );
  }
  return then(
    at(select.word, select.offset),
    keys(`{${select.key}}`),
    expectCaret("node:horizontalrule")
  );
};

const nameOf = (cell: TypingCell) =>
  `${cell.container}, ${
    cell.select.by === "press"
      ? cell.select.shiftPress === undefined
        ? "pressed"
        : "pressed, then Shift and a press on the second"
      : `selected by ${cell.select.key} from ${cell.select.word}`
  }`;

/** `beforeinput` of `init` with no keydown. */
const beforeInputOnly =
  (init: InputEventInit): Step =>
  async () => {
    await act(async () => {
      editable()!.dispatchEvent(
        new InputEvent("beforeinput", {
          bubbles: true,
          cancelable: true,
          ...init,
        })
      );
    });
    await settle();
  };

// the time since the last keydown, read when a composition starts
let lastKeydown: number | undefined;
window.addEventListener(
  "keydown",
  () => {
    lastKeydown = performance.now();
  },
  { capture: true }
);
let gap = 0;
const composeAfter =
  (when: "under" | "over"): Step =>
  async () => {
    const sinceKeydown = () =>
      performance.now() - (lastKeydown ?? Number.NEGATIVE_INFINITY);
    if (when === "over") {
      await quiet();
    } else {
      // a key that changes nothing, so the restart is under 30 ms; pressed
      // again when the press itself took longer than that to come back
      for (let press = 0; press < 50; press += 1) {
        await userEvent.keyboard("{Shift}");
        if (sinceKeydown() < 20) {
          break;
        }
      }
    }
    gap = sinceKeydown();
    await ime("a")();
  };
const expectGap =
  (when: "under" | "over"): Step =>
  async () => {
    if (when === "under") {
      expect(gap, "ms from the last keydown").toBeLessThan(30);
    } else {
      expect(gap, "ms from the last keydown").toBeGreaterThan(30);
    }
  };

/** A write with the letter `k` typed (after a tag) in place of `a`, or gone. */
const withLetter = (html: string, text: string) =>
  html.replace(/>k/, `>${text}`);

describe("D15, K8: a letter with a rule selected", () => {
  for (const cell of TYPING_CELLS) {
    const control = cell.control?.letter === true ? "control: " : "";
    test(`${control}${nameOf(cell)}: a letter by key`, async () => {
      await expectEdit({
        stored: cell.stored,
        place: selectionOf(cell),
        action: letter,
        write: cell.letter,
        caret: cell.caret,
        source: "D15, K8, U1, U2",
      });
    });
    test(`${control}${nameOf(cell)}: insertText with no keydown`, async () => {
      await expectEdit({
        stored: cell.stored,
        place: selectionOf(cell),
        action: beforeInputOnly({ inputType: "insertText", data: "k" }),
        write: cell.letter,
        caret: cell.caret,
        source: "D15, K8, U1, U2",
      });
    });
  }
});

describe("T81.4, F12: a composition with a rule selected", () => {
  for (const cell of TYPING_CELLS) {
    const control = cell.control?.composition === true ? "control: " : "";
    const write = withLetter(cell.letter, "a");
    const caret = cell.caret.replace(":k", ":a");
    for (const when of ["under", "over"] as const) {
      test(`${control}${nameOf(cell)}: restarted ${when} 30 ms`, async () => {
        await expectEdit({
          stored: cell.stored,
          place: selectionOf(cell),
          action: then(composeAfter(when), expectGap(when)),
          write,
          caret,
          source: "T81.4, F12",
        });
      });
    }
    test(`${control}${nameOf(cell)}: Backspace after it removes a composed character`, async () => {
      await expectEdit({
        stored: cell.stored,
        place: then(selectionOf(cell), composeAfter("over")),
        action: keys("{Backspace}"),
        write: withLetter(cell.letter, ""),
        source: "T81.4",
      });
    });
  }
});

describe("F12: a cancelled composition with a rule selected", () => {
  for (const when of ["under", "over"] as const) {
    test(`root, restarted ${when} 30 ms: both stacks as they were`, async () => {
      const onChange = await mount("<p>T0w</p><hr><p>T2w</p>");
      await at("T2w")();
      await letter();
      await keys("{Control>}z{/Control}")();
      const stood = short(lastHtml(onChange));
      expect(stood, "the letter undone").toBe("<p>T0w</p><hr /><p>T2w</p>");
      await pressRule()();
      await expectCaret("node:horizontalrule")();
      if (when === "over") {
        await quiet();
      } else {
        await userEvent.keyboard("{Shift}");
      }
      await imeCancel("empty")();
      expect(short(lastHtml(onChange)), "the value as it stood").toBe(stood);
      // the undo stack as it was: Ctrl+Z changes nothing
      await keys("{Control>}z{/Control}")();
      expect(short(lastHtml(onChange)), "nothing to undo").toBe(stood);
      // the redo stack as it was: Ctrl+Y brings the letter back
      await keys("{Control>}y{/Control}")();
      expect(short(lastHtml(onChange)), "the redo step kept").toBe(
        "<p>T0w</p><hr /><p>T2wk</p>"
      );
    });
  }
});

describe("D15: an image or a figure selected (controls)", () => {
  // typed and composed text beside an image as at `<base>`: the write and
  // the caret (Task 11's measurement at `<base>`)
  for (const cell of IMAGE_TYPING_CELLS) {
    test(`control: ${cell.container}: a letter by key and a composition`, async () => {
      const differ: string[] = [];
      for (const [name, step, write, caret] of [
        ["a letter", letter, cell.letter, cell.caret],
        [
          "a composition",
          composeAfter("over"),
          cell.composed,
          cell.caret.replace(":T0wk", ":T0wa").replace(":k", ":a"),
        ],
      ] as const) {
        const onChange = await mount(cell.stored);
        await at(cell.word, cell.offset)();
        await keys(`{${cell.key}}`)();
        const selected = caretKey();
        await step();
        const written = short(lastHtml(onChange));
        if (
          selected.startsWith("node:") === false ||
          onChange.mock.calls.length !== 1 ||
          written !== write ||
          caretKey() !== caret
        ) {
          differ.push(
            `${name}: ${selected} ${onChange.mock.calls.length} ${written} ${caretKey()}`
          );
        }
      }
      expect(differ).toEqual([]);
    });
  }
});
