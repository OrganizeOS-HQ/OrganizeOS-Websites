// R2, Task 5: a press on a rule (T12, U3), carets at a container's edge
// (section 6's edge-caret row, U1) and a root block's edge beside a rule
// (K6, K7 at the root, U8). Every cell goes through `expectEdit`; a cell
// `<base>` already meets is titled a control.
import { describe, expect, test } from "vitest";
import { act } from "react-dom/test-utils";
import { userEvent } from "@vitest/browser/context";
import {
  at,
  backspace,
  blockType,
  button,
  caretKey,
  del,
  enter,
  expectEdit,
  imageButton,
  keys,
  letter,
  link,
  type Step,
  then,
} from "./rich-text-line-test-kit";
import { editable, editorOf, settle } from "./rich-text-test-harness";
import {
  type EdgeCell,
  type EdgeCommand,
  ENDS_WITH_RULE_ROUTE,
  LIST_ROUTE,
  MIDDLE_RULE_ROUTE,
  ONLY_RULE_FOCUS_ROUTE,
  ONLY_RULE_ROUTE,
  PRESS_CELLS,
  QUOTE_ROUTE,
  ROOT_EDGE_CELLS,
  RTL_ROUTE,
} from "./rich-text-decorator-cells-edge-carets";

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
    await settle();
  };

/** The place's own check: the selection it left. */
const expectCaret =
  (caret: string): Step =>
  async () => {
    expect(caretKey(), "the selection the place left").toBe(caret);
  };

/** `editor.focus()`, the call the toolbar makes, on the mounted field. */
const focusByCode: Step = async () => {
  await act(async () => {
    editorOf()!.focus();
  });
  await settle();
};

const COMMANDS: Record<EdgeCommand, Step> = {
  letter,
  Enter: enter,
  Backspace: backspace,
  Delete: del,
  Paragraph: blockType("Paragraph"),
  "Heading 2": blockType("Heading 2"),
  "Heading 3": blockType("Heading 3"),
  "Heading 4": blockType("Heading 4"),
  Quote: blockType("Quote"),
  Code: blockType("Code"),
  "Bulleted list": button("Bulleted list"),
  "Numbered list": button("Numbered list"),
  Link: link(),
  Divider: button("Divider"),
  Image: imageButton,
};

describe("T12, U3: a press on a rule", () => {
  for (const cell of PRESS_CELLS) {
    test(`control: a press selects the rule and Backspace removes it, ${cell.container}`, async () => {
      await expectEdit({
        stored: cell.stored,
        place: then(pressRule(), expectCaret("node:horizontalrule")),
        action: backspace,
        write: cell.write,
        caret: cell.caret,
        typed: cell.typed,
        source: "T12, T73.1",
      });
    });

    test(`U3: a second and a third press keep the rule selected, then Backspace removes it, ${cell.container}`, async () => {
      await expectEdit({
        stored: cell.stored,
        place: then(
          pressRule(),
          pressRule(),
          expectCaret("node:horizontalrule"),
          pressRule(),
          expectCaret("node:horizontalrule")
        ),
        action: backspace,
        write: cell.write,
        caret: cell.caretAfterThreePresses ?? cell.caret,
        typed: cell.typed,
        source: "U3",
      });
    });
  }
});

type Route = {
  name: string;
  stored: string;
  place: Step;
  placed: string;
  placeWrites?: boolean;
  cells: EdgeCell[];
};

const arrows = (key: string, count: number): Step[] =>
  Array.from({ length: count }, () => keys(`{${key}}`));

const ROUTES: Route[] = [
  {
    name: "Shift+ArrowRight then ArrowRight at a quote's end before a root rule",
    stored: "<blockquote><p>Q0w</p></blockquote><hr><p>T2w</p>",
    place: then(
      at("Q0w"),
      keys("{Shift>}{ArrowRight}{/Shift}"),
      keys("{ArrowRight}")
    ),
    placed: "text:Q0w@3",
    cells: QUOTE_ROUTE,
  },
  {
    name: "Shift+ArrowRight then ArrowRight at a list's end before a root rule",
    stored: "<ul><li>Pw</li></ul><hr><p>T2w</p>",
    place: then(
      at("Pw"),
      keys("{Shift>}{ArrowRight}{/Shift}"),
      keys("{ArrowRight}")
    ),
    placed: "text:Pw@2",
    cells: LIST_ROUTE,
  },
  {
    name: "ArrowLeft from a right-to-left heading's start toward a root rule",
    stored: "<h3>אבג</h3><hr><h3>T2w</h3>",
    // K8 (Task 11): the fourth press selects the rule, and the other key
    // reverses that step
    place: then(
      at("אבג", 0),
      ...arrows("ArrowLeft", 4),
      expectCaret("node:horizontalrule"),
      ...arrows("ArrowRight", 1)
    ),
    placed: "text:אבג@3",
    cells: RTL_ROUTE,
  },
  {
    name: "Backspace on a selected rule between two rules",
    stored: "<p>T0w</p><hr><hr><hr><p>T4w</p>",
    place: then(pressRule(1), backspace),
    placed: "element:root@2",
    placeWrites: true,
    cells: MIDDLE_RULE_ROUTE,
  },
  {
    name: "Backspace on a selected rule that is the only child",
    stored: "<hr>",
    place: then(pressRule(), backspace),
    placed: "element:root@0",
    placeWrites: true,
    cells: ONLY_RULE_ROUTE,
  },
  {
    name: "editor.focus() on content that ends with a rule",
    stored: "<p>T0w</p><hr>",
    place: focusByCode,
    placed: "element:root@2",
    cells: ENDS_WITH_RULE_ROUTE,
  },
  {
    name: "editor.focus() on content that is one rule",
    stored: "<hr>",
    place: focusByCode,
    placed: "element:root@1",
    cells: ONLY_RULE_FOCUS_ROUTE,
  },
];

const titleOf = (cell: EdgeCell) =>
  cell.by === "control"
    ? `control: ${cell.command}`
    : cell.by === "control, no rule names it"
      ? `control: ${cell.command} (no rule names it)`
      : `${cell.command} (${cell.by})`;

describe("section 6's edge-caret row, U1: a caret at a container's edge", () => {
  for (const route of ROUTES) {
    describe(route.name, () => {
      for (const cell of route.cells) {
        test(titleOf(cell), async () => {
          await expectEdit({
            stored: route.stored,
            place: then(route.place, expectCaret(route.placed)),
            placeWrites: route.placeWrites,
            action: COMMANDS[cell.command],
            write: cell.write,
            caret: cell.caret,
            fixedPoint: cell.fixedPoint,
            source: cell.by,
          });
        });
      }
    });
  }
});

describe("U8: a root block's edge beside a root rule", () => {
  for (const cell of ROOT_EDGE_CELLS) {
    test(`${cell.by === "control" ? "control: " : ""}${cell.key}, ${cell.name}`, async () => {
      await expectEdit({
        stored: cell.stored,
        place: at(cell.word, cell.offset),
        action: cell.key === "Delete" ? del : backspace,
        write: cell.write,
        caret: cell.caret,
        source: cell.by,
      });
    });
  }
});
