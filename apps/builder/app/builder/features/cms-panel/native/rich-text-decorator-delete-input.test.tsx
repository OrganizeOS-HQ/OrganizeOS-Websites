// R2, Task 8: deletes that arrive with no keydown (F10, F11). Each cell is
// an R1 test of Backspace or Delete by its real key, sent instead as
// `beforeinput` (`deleteContentBackward`, `deleteContentForward`) with no
// keydown: the same write, onChange count and undo as the key. Review focus
// 3: after a keydown the field does not prevent (key `Unidentified`,
// keyCode 229), the delete is one edit and one undo step. A cell `<base>`
// already meets is titled a control.
import { describe, expect, test } from "vitest";
import { act } from "react-dom/test-utils";
import { cdp, userEvent } from "@vitest/browser/context";
import {
  at,
  backspace,
  del,
  expectEdit,
  LI,
  type Step,
  then,
  W,
} from "./rich-text-line-test-kit";
import { undoDepth } from "./rich-text-line-test-kit-branch";
import { editable, settle } from "./rich-text-test-harness";
import {
  BASE_MEETS,
  DELETE_CELLS,
  type DeleteCell,
  type DeleteKey,
  type DeletePlace,
} from "./rich-text-decorator-cells-delete-input";

type Session = { send: (method: string, params?: object) => Promise<unknown> };
const session = () => cdp() as unknown as Session;

const INPUT_TYPE: Record<DeleteKey, string> = {
  Backspace: "deleteContentBackward",
  Delete: "deleteContentForward",
};

/** `beforeinput` of `inputType` on the field, with no keydown. */
const beforeInputOnly =
  (inputType: string, targetRanges?: () => StaticRange[]): Step =>
  async () => {
    await act(async () => {
      editable()!.dispatchEvent(
        new InputEvent("beforeinput", {
          bubbles: true,
          cancelable: true,
          inputType,
          ...(targetRanges === undefined
            ? {}
            : { targetRanges: targetRanges() }),
        })
      );
    });
    await settle();
  };

/**
 * A keydown of key `Unidentified`, keyCode 229, through the browser's input
 * (the field does not prevent it), then `beforeinput` of `inputType`.
 */
const unidentifiedThen =
  (inputType: string): Step =>
  async () => {
    for (const type of ["rawKeyDown", "keyUp"]) {
      await session().send("Input.dispatchKeyEvent", {
        type,
        key: "Unidentified",
        code: "",
        windowsVirtualKeyCode: 229,
        nativeVirtualKeyCode: 229,
      });
    }
    await beforeInputOnly(inputType)();
  };

/**
 * The time a press holds the button down, in ms. A person's press holds it
 * for longer than this, so the page's selection change from the button
 * going down is delivered before the button comes up, as it is for a person.
 */
const PRESS_HOLD = 100;

/** A real press on the `nth` rule, held as a person holds it. */
const pressRule =
  (nth: number): Step =>
  async () => {
    const rule = editable()!.querySelectorAll<HTMLElement>("hr")[nth];
    expect(rule, "a rule").toBeDefined();
    await userEvent.click(rule, { delay: PRESS_HOLD } as never);
    await settle();
  };

const placeOf = (place: DeletePlace): Step =>
  typeof place === "function" ? place : pressRule(place.pressRule);

/** A delete that writes nothing makes no undo step. */
const noStepWhenNothing =
  (cell: DeleteCell, action: Step): Step =>
  async () => {
    if (cell.write !== null) {
      await action();
      return;
    }
    const depth = undoDepth();
    await action();
    expect(undoDepth(), "no undo step").toEqual(depth);
  };

const expectKeyWrite = (cell: DeleteCell, action: Step) =>
  expectEdit({
    stored: cell.stored,
    place: placeOf(cell.place),
    action: noStepWhenNothing(cell, action),
    write: cell.write,
    caret: cell.caret,
    typed: cell.typed,
    source: `${cell.rule}; ${cell.source}`,
  });

const titleOf = (cell: DeleteCell, how: string) => {
  const title = `${cell.rule}: ${cell.name}, ${INPUT_TYPE[cell.key]} ${how}`;
  return BASE_MEETS.has(title) ? `control: ${title}` : title;
};

describe("F10, F11: a delete sent as beforeinput with no keydown writes what the key writes", () => {
  for (const cell of DELETE_CELLS) {
    test(titleOf(cell, "as beforeinput, no keydown"), async () => {
      await expectKeyWrite(cell, beforeInputOnly(INPUT_TYPE[cell.key]));
    });
  }
});

describe("Review focus 3: a keydown the field does not prevent, then beforeinput, is one edit", () => {
  for (const cell of DELETE_CELLS.filter(({ arrival }) => arrival === true)) {
    test(titleOf(cell, "after a keydown Unidentified 229"), async () => {
      await expectKeyWrite(cell, unidentifiedThen(INPUT_TYPE[cell.key]));
    });
  }
});

/** The index of `child` among the child nodes of `parent`. */
const indexIn = (parent: Node, child: Node) =>
  Array.from(parent.childNodes).findIndex((node) => node === child);

/** The text node of the span whose text is `word`. */
const textOf = (word: string) => {
  const span = [...editable()!.querySelectorAll("span")].find(
    (node) => node.textContent === word
  );
  expect(span, word).toBeDefined();
  return span!.firstChild!;
};

describe("F10, F11: a delete with a target range acts at the caret it arrived at", () => {
  test("control: F10: a caret in a word, deleteContentForward over the next character removes that character", async () => {
    await expectEdit({
      stored: "<p>T0wT1w</p>",
      place: at("T0wT1w", 1),
      action: beforeInputOnly("deleteContentForward", () => {
        const text = textOf("T0wT1w");
        return [
          new StaticRange({
            startContainer: text,
            startOffset: 1,
            endContainer: text,
            endOffset: 2,
          }),
        ];
      }),
      write: "<p>TwT1w</p>",
      caret: "text:TwT1w@1",
      source: "F10",
    });
  });

  test("U8: a root quote's end, deleteContentForward over the root rule after removes the rule only", async () => {
    await expectEdit({
      stored: "<blockquote><p>Q0w</p></blockquote><hr><p>Nw</p>",
      place: at("Q0w"),
      action: beforeInputOnly("deleteContentForward", () => {
        const text = textOf("Q0w");
        const rule = editable()!.querySelector("hr")!;
        return [
          new StaticRange({
            startContainer: text,
            startOffset: 3,
            endContainer: editable()!,
            endOffset: indexIn(editable()!, rule) + 1,
          }),
        ];
      }),
      write: "<blockquote><p>Q0w</p></blockquote><p>Nw</p>",
      caret: "text:Q0w@3",
      source: "F11, U8",
    });
  });

  test("control: D9: a quote's end, deleteContentForward over the rule after removes the rule only", async () => {
    await expectEdit({
      stored: LI("<blockquote><p>Q0w</p></blockquote><hr>"),
      place: at("Q0w"),
      action: beforeInputOnly("deleteContentForward", () => {
        const text = textOf("Q0w");
        const rule = editable()!.querySelector("hr")!;
        const item = rule.parentNode!;
        return [
          new StaticRange({
            startContainer: text,
            startOffset: 3,
            endContainer: item,
            endOffset: indexIn(item, rule) + 1,
          }),
        ];
      }),
      write: W("<li><blockquote><p>Q0w</p></blockquote></li>"),
      caret: "text:Q0w@3",
      source: "F11, D9",
    });
  });
});

describe("Review focus 3: a delete key Lexical handles is followed by no beforeinput", () => {
  const cases: ReadonlyArray<readonly [string, string, Step, Step, string]> = [
    ["Backspace", "<p>T0wT1w</p>", at("T0wT1w", 1), backspace, "<p>0wT1w</p>"],
    ["Delete", "<p>T0wT1w</p>", at("T0wT1w", 1), del, "<p>TwT1w</p>"],
    [
      "Backspace with a rule node-selected",
      "<p>T0w</p><hr><p>T2w</p>",
      pressRule(0),
      backspace,
      "<p>T0w</p><p>T2w</p>",
    ],
  ];
  for (const [name, stored, place, key, write] of cases) {
    test(`control: ${name} by its real key: one edit, no beforeinput`, async () => {
      const inputs: string[] = [];
      const onInput = (event: Event) => {
        inputs.push((event as InputEvent).inputType);
      };
      await expectEdit({
        stored,
        place: then(place, async () => {
          editable()!.addEventListener("beforeinput", onInput, true);
        }),
        action: key,
        write,
        source: "Review focus 3",
      });
      editable()?.removeEventListener("beforeinput", onInput, true);
      expect(inputs, "beforeinput after the key").toEqual([]);
    });
  }
});
