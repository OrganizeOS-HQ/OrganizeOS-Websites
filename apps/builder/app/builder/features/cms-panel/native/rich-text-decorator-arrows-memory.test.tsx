// R2, Task 11 (second file): arrow keys at a rule (K8, 16.17, check 3).
// An arrow passes a rule in every container, in both directions; after a step onto a rule the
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
  mount,
  noWait,
  type Step,
  then,
} from "./rich-text-line-test-kit";
import { editable } from "./rich-text-test-harness";
import {
  ARROW_CONTAINERS,
  isRtl,
  LINK_CELLS,
  NO_WAIT_CONTROLS,
  SIDES,
} from "./rich-text-decorator-cells-arrows";

/**
 * The time a press holds the button down, in ms. A person's press holds it
 * for longer than this, so the page's selection change from the button
 * going down is delivered before the button comes up, as it is for a person.
 */
const PRESS_HOLD = 100;

/** A real press on the `nth` rule, held as a person holds it. */
const pressRule =
  (nth = 0): Step =>
  async () => {
    const rule = editable()!.querySelectorAll<HTMLElement>("hr")[nth];
    expect(rule, "a rule").toBeDefined();
    await userEvent.click(rule, { delay: PRESS_HOLD } as never);
  };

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

describe("K8: with no wait between the keys, 20 of 20", () => {
  // the four walks across a left-to-right and right-to-left boundary, in
  // both orders: onto the rule, then the same key or the other key, every
  // key pressed with no wait; each ends where the same keys with a wait end
  const container = ARROW_CONTAINERS[0];
  for (const sides of SIDES.filter((sides) => sides.dir.includes("then"))) {
    for (const approach of approaches(sides.before, sides.after)) {
      for (const [label, next, caret] of [
        ["the same key", approach.key, approach.again],
        ["the other key", other(approach.key), approach.opposite],
      ] as const) {
        const walk = `${sides.dir}, ${approach.name}, then ${label}`;
        const control = NO_WAIT_CONTROLS.has(walk) ? "control: " : "";
        test(`${control}${container.name}, ${walk}`, async () => {
          const ends: string[] = [];
          for (let run = 0; run < 20; run += 1) {
            await mount(container.html(sides.before, sides.after));
            await approach.start();
            await noWait(arrow(approach.key), arrow(next))();
            ends.push(caretKey());
          }
          expect(ends).toEqual(Array.from({ length: 20 }, () => caret));
        }, 120_000);
      }
    }
  }
});

describe("K8: the direction memory is cleared", () => {
  // `<p>T0w</p><hr><p>דהו</p>`: ArrowRight from דהו's start moves backward
  // onto the rule; with the memory the next ArrowRight goes on to T0w's end,
  // without it the step off the rule follows the sides' rule (they differ:
  // ArrowRight to the next place, דהו's start)
  const stored = "<p>T0w</p><hr><p>דהו</p>";
  const onto = then(
    at("דהו", 0),
    arrow("ArrowRight"),
    expectCaret("node:horizontalrule")
  );
  test("by another key (Shift)", async () => {
    await expectEdit({
      stored,
      place: then(onto, keys("{Shift}"), expectCaret("node:horizontalrule")),
      action: arrow("ArrowRight"),
      write: null,
      caret: "text:דהו@0",
      source: "K8",
    });
  });
  test("by a press on the rule", async () => {
    await expectEdit({
      stored,
      place: then(onto, pressRule(), expectCaret("node:horizontalrule")),
      action: arrow("ArrowRight"),
      write: null,
      caret: "text:דהו@0",
      source: "K8, U3",
    });
  });
  test("not by the step's own key: the memory holds", async () => {
    await expectEdit({
      stored,
      place: onto,
      action: arrow("ArrowRight"),
      write: null,
      caret: "text:T0w@3",
      source: "K8",
    });
  });
});

describe("16.17: the step off a rule selected by a press", () => {
  for (const container of ARROW_CONTAINERS.filter(
    (container) => container.lined === false
  )) {
    test(`${container.name}, right to left: ArrowLeft moves forward`, async () => {
      await expectEdit({
        stored: container.html("אבג", "דהו"),
        place: then(pressRule(), expectCaret("node:horizontalrule")),
        action: arrow("ArrowLeft"),
        write: null,
        caret: "text:דהו@0",
        source: "16.17",
      });
    });
    test(`${container.name}, right to left: ArrowRight moves backward`, async () => {
      await expectEdit({
        stored: container.html("אבג", "דהו"),
        place: then(pressRule(), expectCaret("node:horizontalrule")),
        action: arrow("ArrowRight"),
        write: null,
        caret: "text:אבג@3",
        source: "16.17",
      });
    });
    test(`control: ${container.name}, left to right: ArrowRight moves forward`, async () => {
      await expectEdit({
        stored: container.html("T0w", "T2w"),
        place: then(pressRule(), expectCaret("node:horizontalrule")),
        action: arrow("ArrowRight"),
        write: null,
        caret: "text:T2w@0",
        source: "16.17",
      });
    });
  }
});

describe("check 3: from a link's text at a block's edge the arrow reaches the rule", () => {
  for (const cell of LINK_CELLS) {
    test(`${cell.name}: onto the rule`, async () => {
      await expectEdit({
        stored: cell.stored,
        place: at("Lw", cell.offset),
        action: arrow(cell.key),
        write: null,
        caret: "node:horizontalrule",
        source: "K8, check 3",
      });
    });
    test(`${cell.name}: then past it`, async () => {
      await expectEdit({
        stored: cell.stored,
        place: then(
          at("Lw", cell.offset),
          arrow(cell.key),
          expectCaret("node:horizontalrule")
        ),
        action: arrow(cell.key),
        write: null,
        caret: cell.past,
        source: "K8, check 3",
      });
    });
  }
});
