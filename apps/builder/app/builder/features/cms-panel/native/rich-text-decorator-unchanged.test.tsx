// R2, U11 (D19, 16.10): a toolbar command that changes nothing writes
// nothing, fires no onChange and adds no undo step. Paragraph on blocks that
// already are paragraphs (a quote's paragraph) and Link on a caret whose
// nodes are only images change nothing, at a caret the edge-caret mover put
// in text (O4, O11), at a node selection's twin caret (O16) and at an
// ordinary caret (base's P5 cells of the same commands). Every cell goes
// through `expectEdit` with no write: no onChange, Ctrl+Z restores the state
// before and fires none, Ctrl+Y changes nothing.
import { describe, expect, test } from "vitest";
import { act } from "react-dom/test-utils";
import { userEvent } from "@vitest/browser/context";
import { $getRoot, $isElementNode, type LexicalNode } from "lexical";
import {
  IMG,
  at,
  blockType,
  caretKey,
  clickAt,
  expectEdit,
  keys,
  link,
  type Step,
  then,
} from "./rich-text-line-test-kit";
import { editable, editorOf, settle } from "./rich-text-test-harness";
import type { ToolbarCell } from "./rich-text-decorator-cells-toolbar";
import {
  toolbarCellTest,
  toolbarCellTitle,
} from "./rich-text-decorator-cells-toolbar-places";

const $first = (type: string) => {
  const walk = (node: LexicalNode): LexicalNode | undefined => {
    if (node.getType() === type) {
      return node;
    }
    return $isElementNode(node)
      ? node
          .getChildren()
          .reduce<LexicalNode | undefined>(
            (found, child) => found ?? walk(child),
            undefined
          )
      : undefined;
  };
  return walk($getRoot());
};

/** A real click on the field, then a collapsed element point set by code. */
const byCode =
  ($select: () => void): Step =>
  async () => {
    await userEvent.click(editable()!);
    await settle();
    await act(async () => {
      editorOf()!.update($select);
    });
    await settle();
  };

/** The element point directly before or after the first rule. */
const besideRule = (side: "before" | "after") =>
  byCode(() => {
    const rule = $first("horizontalrule");
    expect(rule, "a rule").toBeDefined();
    const offset = rule!.getIndexWithinParent() + (side === "after" ? 1 : 0);
    rule!.getParentOrThrow().select(offset, offset);
  });

/** The element point `offset` on the first node of `type`. */
const onFirst = (type: string, offset: number) =>
  byCode(() => {
    const node = $first(type);
    expect($isElementNode(node), type).toBe(true);
    if ($isElementNode(node)) {
      node.select(offset, offset);
    }
  });

/** A real click `dy` px above (negative) or below the first rule's middle. */
const clickBesideRule =
  (dy: number): Step =>
  async () => {
    const box = editable()!.querySelector("hr")!.getBoundingClientRect();
    await clickAt(box.left + box.width / 2, box.top + box.height / 2 + dy)();
  };

/** The place's own check: the selection it left. */
const expectCaret =
  (caret: string): Step =>
  async () => {
    expect(caretKey(), "the selection the place left").toBe(caret);
  };

const COMMANDS = { Paragraph: blockType("Paragraph"), Link: link() };

type CaretCell = {
  name: string;
  stored: string;
  place: Step;
  /** The caret the place leaves, and the caret after the command. */
  caret: string;
  command: keyof typeof COMMANDS;
  /** The value after a letter typed at that caret. */
  typed: string;
};

const QUOTE_THEN_RULE = "<blockquote><p>Q0w</p></blockquote><hr><p>T2w</p>";
const QUOTE_THEN_RULE_TYPED =
  "<blockquote><p>Q0wk</p></blockquote><hr /><p>T2w</p>";
const RULE_IN_QUOTE = "<blockquote><p>Q0w</p><hr><p>Q2w</p></blockquote>";

/** O4, O11: at the caret the edge-caret mover put in a quote's paragraph. */
const MOVED_CARET_CELLS: CaretCell[] = [
  {
    name: "Shift+ArrowRight then ArrowRight at a quote's end before a root rule",
    stored: QUOTE_THEN_RULE,
    place: then(
      at("Q0w"),
      keys("{Shift>}{ArrowRight}{/Shift}"),
      keys("{ArrowRight}")
    ),
    caret: "text:Q0w@3",
    command: "Paragraph",
    typed: QUOTE_THEN_RULE_TYPED,
  },
  {
    name: "root, after a quote, before a rule: the element point before the rule",
    stored: QUOTE_THEN_RULE,
    place: besideRule("before"),
    caret: "text:Q0w@3",
    command: "Paragraph",
    typed: QUOTE_THEN_RULE_TYPED,
  },
  {
    name: "root list, after a quote, before a rule: the element point before the rule",
    stored: "<ul><li>Pw</li></ul><blockquote><p>Q0w</p></blockquote><hr>",
    place: besideRule("before"),
    caret: "text:Q0w@3",
    command: "Paragraph",
    typed: "<ul><li>Pw</li></ul><blockquote><p>Q0wk</p></blockquote><hr />",
  },
  {
    name: "root, after a rule, before a quote: the element point after the rule",
    stored: "<p>T0w</p><hr><blockquote><p>Q2w</p></blockquote>",
    place: besideRule("after"),
    caret: "text:Q2w@0",
    command: "Paragraph",
    typed: "<p>T0w</p><hr /><blockquote><p>kQ2w</p></blockquote>",
  },
];

/** Base's P5 cells of the same commands, at an ordinary caret. */
const ORDINARY_CARET_CELLS: CaretCell[] = [
  {
    name: "a quote's two paragraphs, the end of the first",
    stored: "<blockquote><p>Q0a</p><p>Q0b</p></blockquote>",
    place: at("Q0a", 3),
    caret: "text:Q0a@3",
    command: "Paragraph",
    typed: "<blockquote><p>Q0ak</p><p>Q0b</p></blockquote>",
  },
  {
    name: "a quote's two paragraphs, the start of the second",
    stored: "<blockquote><p>Q0a</p><p>Q0b</p></blockquote>",
    place: at("Q0b", 0),
    caret: "text:Q0b@0",
    command: "Paragraph",
    typed: "<blockquote><p>Q0a</p><p>kQ0b</p></blockquote>",
  },
  {
    name: "a quote before a root rule, a click at the quote's end",
    stored: QUOTE_THEN_RULE,
    place: at("Q0w", 3),
    caret: "text:Q0w@3",
    command: "Paragraph",
    typed: QUOTE_THEN_RULE_TYPED,
  },
  {
    name: "a quote before a root rule, Shift+ArrowRight then ArrowLeft",
    stored: QUOTE_THEN_RULE,
    place: then(
      at("Q0w"),
      keys("{Shift>}{ArrowRight}{/Shift}"),
      keys("{ArrowLeft}")
    ),
    caret: "text:Q0w@3",
    command: "Paragraph",
    typed: QUOTE_THEN_RULE_TYPED,
  },
  {
    name: "a rule between a quote's paragraphs, a click at the first's end",
    stored: RULE_IN_QUOTE,
    place: at("Q0w", 3),
    caret: "text:Q0w@3",
    command: "Paragraph",
    typed: "<blockquote><p>Q0wk</p><hr /><p>Q2w</p></blockquote>",
  },
  {
    name: "a rule between a quote's paragraphs, a click at the second's start",
    stored: RULE_IN_QUOTE,
    place: at("Q2w", 0),
    caret: "text:Q2w@0",
    command: "Paragraph",
    typed: "<blockquote><p>Q0w</p><hr /><p>kQ2w</p></blockquote>",
  },
  {
    name: "a rule between a quote's paragraphs, a click 6 px above the rule",
    stored: RULE_IN_QUOTE,
    place: clickBesideRule(-6),
    caret: "text:Q2w@0",
    command: "Paragraph",
    typed: "<blockquote><p>Q0w</p><hr /><p>kQ2w</p></blockquote>",
  },
  {
    name: "a rule between a quote's paragraphs, a click 6 px below the rule",
    stored: RULE_IN_QUOTE,
    place: clickBesideRule(6),
    caret: "text:Q2w@0",
    command: "Paragraph",
    typed: "<blockquote><p>Q0w</p><hr /><p>kQ2w</p></blockquote>",
  },
  {
    name: "a rule beside quotes, a click at the second quote's start",
    stored:
      "<blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote>",
    place: at("Q2w", 0),
    caret: "text:Q2w@0",
    command: "Paragraph",
    typed:
      "<blockquote><p>Q0w</p></blockquote><hr /><blockquote><p>kQ2w</p></blockquote>",
  },
  {
    name: "an image in a quote's paragraph, a click after it",
    stored: `<blockquote><p>T0w${IMG}T2w</p></blockquote>`,
    place: at("T2w", 0),
    caret: "text:T2w@0",
    command: "Paragraph",
    typed: "<blockquote><p>T0w<img />kT2w</p></blockquote>",
  },
  {
    name: "an image that ends a root paragraph, the element point after it",
    stored: `<p>T0w${IMG}</p><p>T1w</p>`,
    place: onFirst("paragraph", 2),
    caret: "element:paragraph@2",
    command: "Link",
    typed: "<p>T0w<img />k</p><p>T1w</p>",
  },
];

const caretCellTest = (cell: CaretCell) =>
  test(`U11: ${cell.command} changes nothing, ${cell.name}`, async () => {
    await expectEdit({
      stored: cell.stored,
      place: then(cell.place, expectCaret(cell.caret)),
      action: COMMANDS[cell.command],
      write: null,
      caret: cell.caret,
      typed: cell.typed,
      source: "U11, D19",
    });
  });

describe("U11 (O4, O11): Paragraph at a moved caret in a quote's paragraph", () => {
  for (const cell of MOVED_CARET_CELLS) {
    caretCellTest(cell);
  }
});

describe("U11 (D19): base's P5 cells of Paragraph and Link at an ordinary caret", () => {
  for (const cell of ORDINARY_CARET_CELLS) {
    caretCellTest(cell);
  }
});

/**
 * O16: at a node selection the command acts at the twin caret (T3), where
 * it changes nothing, so nothing is written and the caret is the twin
 * caret. The same command at the twin caret placed in the same run gives
 * the same result.
 */
const nodeCells = (
  container: string,
  selects: number[],
  command: "Paragraph" | "Link",
  caret: string,
  typed: string
) =>
  selects.map(
    (select): ToolbarCell => ({
      container,
      select,
      command,
      write: null,
      caret,
      typed,
      same: "all",
      by: "U11",
    })
  );

const NODE_CELLS: ToolbarCell[] = [
  ...nodeCells(
    "rule in quote, between paragraphs",
    [0, 1, 2],
    "Paragraph",
    "text:Q2w@0",
    "<blockquote><p>Q0w</p><hr /><p>kQ2w</p></blockquote>"
  ),
  ...nodeCells(
    "image in quote",
    [0, 1],
    "Paragraph",
    "text:T2w@0",
    "<blockquote><p>T0w<img />kT2w</p></blockquote>"
  ),
  ...nodeCells(
    "rule in root, beside quotes",
    [0],
    "Paragraph",
    "text:Q2w@0",
    "<blockquote><p>Q0w</p></blockquote><hr /><blockquote><p>kQ2w</p></blockquote>"
  ),
  ...nodeCells(
    "image in root paragraph, last",
    [0, 1],
    "Link",
    "element:paragraph@2",
    "<p>T0w<img />k</p><p>T1w</p>"
  ),
];

describe("U11 (O16): Paragraph and Link at a node selection that change nothing", () => {
  for (const cell of NODE_CELLS) {
    test(toolbarCellTitle(cell), () => toolbarCellTest(cell));
  }
});
