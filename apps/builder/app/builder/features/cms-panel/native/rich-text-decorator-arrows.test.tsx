// R2, Task 11: arrow keys at a rule (K8, 16.17, check 3). An arrow passes a
// rule in every container, in both directions; after a step onto a rule the
// same key continues that step's motion and the other key reverses it,
// whatever the direction of the text on either side; the step off a rule
// selected by a press follows the lined item's rule in ordinary content
// too; and from a link's text at a block's edge the arrow reaches the rule.
// Every cell goes through `expectEdit`; a cell `<base>` already meets is
// titled a control.
import { describe, expect, test } from "vitest";
import { userEvent } from "@vitest/browser/context";
import {
  at,
  caretKey,
  expectEdit,
  keys,
  type Step,
  then,
} from "./rich-text-line-test-kit";
import { editable, settle } from "./rich-text-test-harness";
import {
  ARROW_CONTAINERS,
  isRtl,
  isStepControl,
  NO_TEXT_PLACE_ARROW_CELLS,
  type NoTextPlaceArrowCell,
  SIDES,
} from "./rich-text-decorator-cells-arrows";

/** The place's own check: the selection it left. */
const expectCaret =
  (caret: string): Step =>
  async () => {
    expect(caretKey(), "the selection the place left").toBe(caret);
  };

const arrow = (key: "ArrowLeft" | "ArrowRight") => keys(`{${key}}`);

/** The key that moves forward (`true`) or backward in a word's direction. */
const keyFor = (word: string, forward: boolean) =>
  forward !== isRtl(word) ? "ArrowRight" : "ArrowLeft";
const other = (key: "ArrowLeft" | "ArrowRight") =>
  key === "ArrowLeft" ? "ArrowRight" : "ArrowLeft";

const endOf = (word: string) => `text:${word}@${word.length}`;
const startOf = (word: string) => `text:${word}@0`;

type Approach = {
  /** Where the walk starts, and the key that steps onto the rule. */
  name: string;
  start: Step;
  key: "ArrowLeft" | "ArrowRight";
  /** The caret the same key gives next (past the rule), and the other key. */
  again: string;
  opposite: string;
};

const approaches = (before: string, after: string): Approach[] => [
  {
    name: `from ${before}'s end`,
    start: at(before),
    key: keyFor(before, true),
    again: startOf(after),
    opposite: endOf(before),
  },
  {
    name: `from ${after}'s start`,
    start: at(after, 0),
    key: keyFor(after, false),
    again: endOf(before),
    opposite: startOf(after),
  },
];

describe("K8: an arrow onto a rule, then the same key or the other key", () => {
  for (const container of ARROW_CONTAINERS) {
    for (const sides of SIDES) {
      const stored = container.html(sides.before, sides.after);
      for (const approach of approaches(sides.before, sides.after)) {
        const control = isStepControl(
          container,
          sides,
          approach.name.endsWith("'s end")
        )
          ? "control: "
          : "";
        for (const [label, next, caret] of [
          ["the same key continues", approach.key, approach.again],
          ["the other key reverses", other(approach.key), approach.opposite],
        ] as const) {
          test(`${control}${container.name}, ${sides.dir}, ${approach.name}: ${label}`, async () => {
            await expectEdit({
              stored,
              place: then(
                approach.start,
                arrow(approach.key),
                expectCaret("node:horizontalrule")
              ),
              action: arrow(next),
              write: null,
              caret,
              source: "K8",
            });
          });
        }
      }
    }
  }
});

/**
 * The time a press holds the button down, in ms. A person's press holds it
 * for longer than this, so the page's selection change from the button
 * going down is delivered before the button comes up, as it is for a person.
 */
const PRESS_HOLD = 100;

/** The walk to the measured key, each step's caret checked. */
const walkOf = (cell: NoTextPlaceArrowCell): Step =>
  then(
    cell.from === "press"
      ? then(async () => {
          const rule = editable()!.querySelector<HTMLElement>("hr");
          expect(rule, "a rule").not.toBeNull();
          await userEvent.click(rule!, { delay: PRESS_HOLD } as never);
          await settle();
        }, expectCaret("node:horizontalrule"))
      : at(cell.from.word, cell.from.offset),
    ...cell.path.flatMap((step) => [arrow(step.key), expectCaret(step.caret)])
  );

describe("K8, U1: an arrow again from a rule with no text place beyond it", () => {
  for (const cell of NO_TEXT_PLACE_ARROW_CELLS) {
    test(`${cell.control === true ? "control: " : ""}${cell.name}`, async () => {
      await expectEdit({
        stored: cell.stored,
        place: walkOf(cell),
        action: arrow(cell.key),
        write: null,
        caret: cell.caret,
        typed: cell.typed,
        source: "K8, U1, the edge-caret row",
      });
    });
  }
});
