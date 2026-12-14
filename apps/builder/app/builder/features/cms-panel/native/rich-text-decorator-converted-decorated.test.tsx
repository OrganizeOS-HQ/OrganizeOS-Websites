// R2, Task 19 (U15, F1 of the fourth independent check): Block type over a
// range that also holds a rule or a figure keeps an end that stands in an
// empty list item, in the block made for that item. The cells and their
// reading are in `rich-text-decorator-cells-converted-decorated.ts`. Every
// cell goes through `expectEdit`: the write (none where the command writes
// nothing), the onChange count, the selection after, undo (the range with
// its direction), redo, the letter after, no console error, each step
// under 2,000 ms and the fixed point. A cell `<base>` already meets is
// titled a control. The file runs in the decorators-c project
// (`apps/builder/vitest.config.ts`).
//
// R2, Task 20 (D19, U11; A2 of the fifth independent check): Paragraph over
// a range of a quote's paragraphs that also holds a rule changes nothing, so
// it writes nothing, fires no onChange and adds no undo step, as it does
// where the range holds no rule. A rule in the range is not a block the
// command replaces. Paragraph over a range that holds a heading still
// writes.
import { describe, expect, test } from "vitest";
import {
  DECORATED_RANGE_CELLS,
  DECORATED_RANGE_PLACES,
  DECORATED_RANGE_SHAPES,
  type DecoratedRangeCell,
} from "./rich-text-decorator-cells-converted-decorated";
import { rangeBetween } from "./rich-text-decorator-cells-divider-range";
import { FIG } from "./rich-text-decorator-cells-paste";
import {
  at,
  blockType,
  caretKey,
  expectEdit,
  keys,
  selectAll,
  type Step,
  then,
} from "./rich-text-line-test-kit";

const titleOf = (cell: DecoratedRangeCell) =>
  `${cell.by}: ${cell.command} over a range with ${cell.shape}, ${cell.place}`;

describe("U15: Block type over a range that holds a rule or a figure", () => {
  for (const cell of DECORATED_RANGE_CELLS) {
    test(titleOf(cell), async () => {
      await expectEdit({
        stored: DECORATED_RANGE_SHAPES[cell.shape],
        place: then(DECORATED_RANGE_PLACES[cell.place], async () => {
          expect(caretKey(), "the selection before the command").toBe(
            cell.placed
          );
        }),
        action: blockType(cell.command),
        write: cell.write,
        caret: cell.caret,
        typed: cell.typed,
        source: cell.by,
      });
    });
  }
});

const QUOTE_RULE = "<blockquote><p>Pw</p><hr><p>Nw</p></blockquote>";
const QUOTE_RULE_RULE = "<blockquote><p>Pw</p><hr><hr><p>Nw</p></blockquote>";
const QUOTE_NO_RULE = "<blockquote><p>Pw</p><p>Nw</p></blockquote>";
const SHIFT_CTRL_END = "{Shift>}{Control>}{End}{/Control}{/Shift}";
const SHIFT_CTRL_HOME = "{Shift>}{Control>}{Home}{/Control}{/Shift}";

type ParagraphRangeCell = {
  name: string;
  stored: string;
  place: Step;
  /** The selection before the command, and after it where nothing is written. */
  placed: string;
  /** Null where the command writes nothing. */
  write: string | null;
  caret: string;
  /** Left out where the letter is not this block's subject. */
  typed?: string;
  by: string;
};

const PARAGRAPH_RANGE_CELLS: ParagraphRangeCell[] = [
  {
    name: "a quote's paragraphs and a rule, Ctrl+A",
    stored: QUOTE_RULE,
    place: then(at("Pw", 1), selectAll),
    placed: "text:Pw@0|text:Nw@2",
    write: null,
    caret: "text:Pw@0|text:Nw@2",
    typed: "<blockquote><p>k</p></blockquote>",
    by: "D19",
  },
  {
    name: "a quote's paragraphs and a rule, click Pw@1, Shift+Ctrl+End",
    stored: QUOTE_RULE,
    place: then(at("Pw", 1), keys(SHIFT_CTRL_END)),
    placed: "text:Pw@1|text:Nw@2",
    write: null,
    caret: "text:Pw@1|text:Nw@2",
    typed: "<blockquote><p>Pk</p></blockquote>",
    by: "D19",
  },
  {
    name: "a quote's paragraphs and a rule, click Nw@1, Shift+Ctrl+Home",
    stored: QUOTE_RULE,
    place: then(at("Nw", 1), keys(SHIFT_CTRL_HOME)),
    placed: "text:Nw@1|text:Pw@0",
    write: null,
    caret: "text:Nw@1|text:Pw@0",
    typed: "<blockquote><p>kw</p></blockquote>",
    by: "D19",
  },
  {
    name: "a quote's paragraphs and a rule, click Pw@1, Shift+ArrowDown",
    stored: QUOTE_RULE,
    place: then(at("Pw", 1), keys("{Shift>}{ArrowDown}{/Shift}")),
    placed: "text:Pw@1|text:Nw@1",
    write: null,
    caret: "text:Pw@1|text:Nw@1",
    typed: "<blockquote><p>Pkw</p></blockquote>",
    by: "D19",
  },
  {
    name: "a quote's paragraphs and a rule, Pw@0 to Nw@2 by code",
    stored: QUOTE_RULE,
    place: rangeBetween({ text: "Pw", offset: 0 }, { text: "Nw", offset: 2 }),
    placed: "text:Pw@0|text:Nw@2",
    write: null,
    caret: "text:Pw@0|text:Nw@2",
    typed: "<blockquote><p>k</p></blockquote>",
    by: "D19",
  },
  {
    name: "a quote's paragraphs and two rules, Ctrl+A",
    stored: QUOTE_RULE_RULE,
    place: then(at("Pw", 1), selectAll),
    placed: "text:Pw@0|text:Nw@2",
    write: null,
    caret: "text:Pw@0|text:Nw@2",
    typed: "<blockquote><p>k</p></blockquote>",
    by: "D19",
  },
  {
    name: "a quote ending in a rule and a paragraph after it, click Pw@1, Shift+ArrowDown",
    stored: "<blockquote><p>Pw</p><hr></blockquote><p>Zw</p>",
    place: then(at("Pw", 1), keys("{Shift>}{ArrowDown}{/Shift}")),
    placed: "text:Pw@1|text:Zw@2",
    write: null,
    caret: "text:Pw@1|text:Zw@2",
    typed: "<blockquote><p>Pk</p></blockquote>",
    by: "D19",
  },
  {
    name: "a quote's paragraphs and a rule and a paragraph after it, click Pw@1, Shift+Ctrl+End",
    stored: "<blockquote><p>Pw</p><hr><p>Nw</p></blockquote><p>Zw</p>",
    place: then(at("Pw", 1), keys(SHIFT_CTRL_END)),
    placed: "text:Pw@1|text:Zw@2",
    write: null,
    caret: "text:Pw@1|text:Zw@2",
    typed: "<blockquote><p>Pk</p></blockquote>",
    by: "D19",
  },
  {
    name: "a quote's paragraphs and a rule, click Pw@1, Shift+End (no rule in the range)",
    stored: QUOTE_RULE,
    place: then(at("Pw", 1), keys("{Shift>}{End}{/Shift}")),
    placed: "text:Pw@1|text:Pw@2",
    write: null,
    caret: "text:Pw@1|text:Pw@2",
    typed: "<blockquote><p>Pk</p><hr /><p>Nw</p></blockquote>",
    by: "D19",
  },
  {
    name: "a quote's paragraphs and a rule, click Pw@1 (a caret)",
    stored: QUOTE_RULE,
    place: at("Pw", 1),
    placed: "text:Pw@1",
    write: null,
    caret: "text:Pw@1",
    typed: "<blockquote><p>Pkw</p><hr /><p>Nw</p></blockquote>",
    by: "D19",
  },
  {
    name: "a quote's paragraphs with no rule, Ctrl+A",
    stored: QUOTE_NO_RULE,
    place: then(at("Pw", 1), selectAll),
    placed: "text:Pw@0|text:Nw@2",
    write: null,
    caret: "text:Pw@0|text:Nw@2",
    typed: "<blockquote><p>k</p></blockquote>",
    by: "D19",
  },
  {
    name: "a quote's paragraphs with no rule, click Pw@1, Shift+Ctrl+End",
    stored: QUOTE_NO_RULE,
    place: then(at("Pw", 1), keys(SHIFT_CTRL_END)),
    placed: "text:Pw@1|text:Nw@2",
    write: null,
    caret: "text:Pw@1|text:Nw@2",
    typed: "<blockquote><p>Pk</p></blockquote>",
    by: "D19",
  },
  {
    name: "a quote's paragraph, a figure after it and a paragraph, click Pw@1, Shift+Ctrl+End",
    stored: `<blockquote><p>Pw</p></blockquote>${FIG}<p>Zw</p>`,
    place: then(at("Pw", 1), keys(SHIFT_CTRL_END)),
    placed: "text:Pw@1|text:Zw@2",
    write: null,
    caret: "text:Pw@1|text:Zw@2",
    typed: "<blockquote><p>Pk</p></blockquote>",
    by: "D19",
  },
  {
    name: "a quote's paragraph, a rule after it and a paragraph, click Pw@1, Shift+Ctrl+End",
    stored: "<blockquote><p>Pw</p></blockquote><hr><p>Zw</p>",
    place: then(at("Pw", 1), keys(SHIFT_CTRL_END)),
    placed: "text:Pw@1|text:Zw@2",
    write: null,
    caret: "text:Pw@1|text:Zw@2",
    typed: "<blockquote><p>Pk</p></blockquote>",
    by: "D19",
  },
  {
    name: "a quote that starts with a rule, Ctrl+A",
    stored: "<blockquote><hr><p>Nw</p></blockquote>",
    place: then(at("Nw", 1), selectAll),
    placed: "element:quote@0|text:Nw@2",
    write: null,
    caret: "element:quote@0|text:Nw@2",
    by: "D19",
  },
  {
    name: "a paragraph, a rule and a heading, click Nw@1, Shift+Ctrl+Home",
    stored: "<p>Pw</p><hr><h2>Nw</h2>",
    place: then(at("Nw", 1), keys(SHIFT_CTRL_HOME)),
    placed: "text:Nw@1|text:Pw@0",
    write: "<p>Pw</p><hr /><p>Nw</p>",
    caret: "text:Nw@1|text:Pw@0",
    typed: "<p>kw</p>",
    by: "control",
  },
  {
    name: "two headings and a rule, Ctrl+A",
    stored: "<h2>Pw</h2><hr><h2>Nw</h2>",
    place: then(at("Pw", 1), selectAll),
    placed: "text:Pw@0|text:Nw@2",
    write: "<p>Pw</p><hr /><p>Nw</p>",
    caret: "text:Pw@0|text:Nw@2",
    typed: "<p>k</p>",
    by: "control",
  },
];

describe("D19 (U11): Paragraph over a range that holds a rule", () => {
  for (const cell of PARAGRAPH_RANGE_CELLS) {
    const title =
      cell.write === null
        ? `${cell.by}: Paragraph changes nothing, ${cell.name}`
        : `${cell.by}: Paragraph over ${cell.name}`;
    test(title, async () => {
      await expectEdit({
        stored: cell.stored,
        place: then(cell.place, async () => {
          expect(caretKey(), "the selection before the command").toBe(
            cell.placed
          );
        }),
        action: blockType("Paragraph"),
        write: cell.write,
        caret: cell.caret,
        typed: cell.typed,
        source: cell.by,
      });
    });
  }
});
