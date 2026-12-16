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
  ime,
  imageButton,
  keys,
  letter,
  link,
  pasteHtml,
  pasteText,
  quiet,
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

/** `beforeinput` insertText of `k` with no keydown. */
const insertTextOnly: Step = async () => {
  await act(async () => {
    editable()!.dispatchEvent(
      new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "insertText",
        data: "k",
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
/** A composition of `a`, started more or less than 30 ms after the last keydown. */
const composeAfter =
  (when: "under" | "over"): Step =>
  async () => {
    if (when === "over") {
      await quiet();
    } else {
      // a key that changes nothing, so the restart is under 30 ms
      await userEvent.keyboard("{Shift}");
    }
    const gap = performance.now() - (lastKeydown ?? Number.NEGATIVE_INFINITY);
    if (when === "under") {
      expect(gap, "ms from the last keydown").toBeLessThan(30);
    } else {
      expect(gap, "ms from the last keydown").toBeGreaterThan(30);
    }
    await ime("a")();
  };

type QuoteEdgeRoute = {
  name: string;
  stored: string;
  place: Step;
  placed: string;
  /** The value with `k` written in U1's new paragraph beside the rule. */
  letter: string;
  /** Enter, a plain-text paste of `Tq`, an HTML paste of `Hq`, Image. */
  enter: string;
  pasteText: string;
  pasteHtml: string;
  image: string;
};

const QUOTE_EDGE_ROUTES: QuoteEdgeRoute[] = [
  {
    name: "ArrowLeft from Nw's start to a quote's end after its last rule",
    stored: "<p>Pw</p><blockquote><p>X1w</p><hr></blockquote><p>Nw</p>",
    place: then(at("Nw", 0), keys("{ArrowLeft}")),
    placed: "element:quote@2",
    letter:
      "<p>Pw</p><blockquote><p>X1w</p><hr /><p>k</p></blockquote><p>Nw</p>",
    enter: "<p>Pw</p><blockquote><p>X1w</p><hr /><p></p></blockquote><p>Nw</p>",
    pasteText:
      "<p>Pw</p><blockquote><p>X1w</p><hr /><p>Tq</p></blockquote><p>Nw</p>",
    pasteHtml:
      "<p>Pw</p><blockquote><p>X1w</p><hr /><p>Hq</p></blockquote><p>Nw</p>",
    image:
      "<p>Pw</p><blockquote><p>X1w</p><hr /><p><img /></p></blockquote><p>Nw</p>",
  },
  {
    name: "ArrowLeft from Nw's start to the end of a quote in an item, after its last rule",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><hr></blockquote></li><li>Nw</li></ul>",
    place: then(at("Nw", 0), keys("{ArrowLeft}")),
    placed: "element:quote@2",
    letter:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><hr /><p>k</p></blockquote></li><li>Nw</li></ul>",
    enter:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><hr /><p></p></blockquote></li><li>Nw</li></ul>",
    pasteText:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><hr /><p>Tq</p></blockquote></li><li>Nw</li></ul>",
    pasteHtml:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><hr /><p>Hq</p></blockquote></li><li>Nw</li></ul>",
    image:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><hr /><p><img /></p></blockquote></li><li>Nw</li></ul>",
  },
  {
    name: "ArrowRight from Pw's end to a quote's start before its first rule",
    stored: "<p>Pw</p><blockquote><hr><p>X1w</p></blockquote><p>Nw</p>",
    place: then(at("Pw"), keys("{ArrowRight}")),
    placed: "element:quote@0",
    letter:
      "<p>Pw</p><blockquote><p>k</p><hr /><p>X1w</p></blockquote><p>Nw</p>",
    enter: "<p>Pw</p><blockquote><p></p><hr /><p>X1w</p></blockquote><p>Nw</p>",
    pasteText:
      "<p>Pw</p><blockquote><p>Tq</p><hr /><p>X1w</p></blockquote><p>Nw</p>",
    pasteHtml:
      "<p>Pw</p><blockquote><p>Hq</p><hr /><p>X1w</p></blockquote><p>Nw</p>",
    image:
      "<p>Pw</p><blockquote><p><img /></p><hr /><p>X1w</p></blockquote><p>Nw</p>",
  },
];

describe("U1: text at a collapsed caret beside a quote's edge rule", () => {
  for (const route of QUOTE_EDGE_ROUTES) {
    describe(route.name, () => {
      const place = then(route.place, expectCaret(route.placed));
      const composed = route.letter.replace("<p>k</p>", "<p>a</p>");
      const cells: Array<[string, Step, string, string, string]> = [
        [
          "a letter by key",
          letter,
          route.letter,
          "text:k@1",
          route.letter.replace("<p>k</p>", "<p>kk</p>"),
        ],
        [
          "insertText with no keydown",
          insertTextOnly,
          route.letter,
          "text:k@1",
          route.letter.replace("<p>k</p>", "<p>kk</p>"),
        ],
        [
          "a composition restarted over 30 ms",
          composeAfter("over"),
          composed,
          "text:a@1",
          composed.replace("<p>a</p>", "<p>ak</p>"),
        ],
        [
          "a composition restarted under 30 ms",
          composeAfter("under"),
          composed,
          "text:a@1",
          composed.replace("<p>a</p>", "<p>ak</p>"),
        ],
        [
          "control: Enter",
          enter,
          route.enter,
          "element:paragraph@0",
          route.enter.replace("<p></p>", "<p>k</p>"),
        ],
        [
          "control: a plain-text paste",
          pasteText("Tq"),
          route.pasteText,
          "text:Tq@2",
          route.pasteText.replace("Tq", "Tqk"),
        ],
        [
          "control: an HTML paste",
          pasteHtml("<p>Hq</p>"),
          route.pasteHtml,
          "text:Hq@2",
          route.pasteHtml.replace("Hq", "Hqk"),
        ],
        [
          "control: Image",
          imageButton,
          route.image,
          "element:paragraph@1",
          route.image.replace("<img />", "<img />k"),
        ],
      ];
      for (const [name, action, write, caret, typed] of cells) {
        test(name, async () => {
          await expectEdit({
            stored: route.stored,
            place,
            action,
            write,
            caret,
            typed,
            source: "U1",
          });
        });
      }
    });
  }
});
