// R2, Task 17 (N2 of the second independent check): Divider at the point
// before a quote's leading rule (O23's point) leaves no empty quote (T2).
// U1's paragraph is made there and stays in the quote with the caret in
// it, and the rule goes before the quote, split up to the root at that
// edge: the mirror of the branch for a quote's last rule (O22). The same
// write for a collapsed caret there, by keys or by code, and for a range
// that starts there (U13): Ctrl+A, and the same range set by code in both
// directions. The quote at the root, after a paragraph or a list, after
// another quote, in a plain list item and in a lined item. U1's paragraph
// in the middle of a quote (between two rules) is a check that Lexical's
// own split there leaves no empty copy. A figure never stands in a quote
// (the normaliser's rule), so it has no such point. `base` is `<base>`'s
// write, for the record; a cell `<base>` already meets is titled a
// control. Every cell goes through `expectEdit`: the write, one onChange,
// the caret, undo (the range with its direction), redo, the letter after,
// no console error, each step under 2,000 ms and the fixed point.
import { describe, expect, test } from "vitest";
import { rangeBetween } from "./rich-text-decorator-cells-divider-range";
import {
  at,
  beside,
  button,
  caretKey,
  expectEdit,
  keys,
  LI,
  type Step,
  then,
} from "./rich-text-line-test-kit";

const PLACES: Record<string, Step> = {
  "click X1w@0, ArrowLeft twice": then(
    at("X1w", 0),
    keys("{ArrowLeft}{ArrowLeft}")
  ),
  "before the rule by code": beside("horizontalrule", "before"),
  "before the last rule by code": beside("horizontalrule", "before", {
    last: true,
  }),
  "after the first rule by code": beside("horizontalrule", "after"),
  "Ctrl+A": then(at("X1w", 1), keys("{Control>}a{/Control}")),
};

type Cell = {
  stored: string;
  place: string;
  /** The selection the place leaves, before Divider. */
  placed: string;
  write: string;
  caret: string;
  typed: string;
  /** "control" where `<base>` gives this cell; otherwise the requirement. */
  by: "control" | "T2" | "U1, T2";
  base: string;
};

const CELLS: Cell[] = [
  {
    stored: "<blockquote><hr><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft twice",
    placed: "element:quote@0",
    write: "<hr /><blockquote><p></p><hr /><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed: "<hr /><blockquote><p>k</p><hr /><p>X1w</p></blockquote>",
    by: "T2",
    base: "<blockquote></blockquote><hr /><blockquote><hr /><p>X1w</p></blockquote>",
  },
  {
    stored: "<blockquote><hr><p>X1w</p></blockquote>",
    place: "before the rule by code",
    placed: "element:quote@0",
    write: "<hr /><blockquote><p></p><hr /><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed: "<hr /><blockquote><p>k</p><hr /><p>X1w</p></blockquote>",
    by: "T2",
    base: "<blockquote></blockquote><hr /><blockquote><hr /><p>X1w</p></blockquote>",
  },
  {
    stored: "<blockquote><hr><p>X1w</p></blockquote><p>Nw</p>",
    place: "before the rule by code",
    placed: "element:quote@0",
    write: "<hr /><blockquote><p></p><hr /><p>X1w</p></blockquote><p>Nw</p>",
    caret: "element:paragraph@0",
    typed: "<hr /><blockquote><p>k</p><hr /><p>X1w</p></blockquote><p>Nw</p>",
    by: "T2",
    base: "<blockquote></blockquote><hr /><blockquote><hr /><p>X1w</p></blockquote><p>Nw</p>",
  },
  {
    stored: "<p>Pw</p><blockquote><hr><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft twice",
    placed: "element:quote@0",
    write: "<p>Pw</p><hr /><blockquote><p></p><hr /><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed: "<p>Pw</p><hr /><blockquote><p>k</p><hr /><p>X1w</p></blockquote>",
    by: "T2",
    base: "<p>Pw</p><blockquote></blockquote><hr /><blockquote><hr /><p>X1w</p></blockquote>",
  },
  {
    stored: "<p>Pw</p><blockquote><hr><p>X1w</p></blockquote>",
    place: "before the rule by code",
    placed: "element:quote@0",
    write: "<p>Pw</p><hr /><blockquote><p></p><hr /><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed: "<p>Pw</p><hr /><blockquote><p>k</p><hr /><p>X1w</p></blockquote>",
    by: "T2",
    base: "<p>Pw</p><blockquote></blockquote><hr /><blockquote><hr /><p>X1w</p></blockquote>",
  },
  {
    stored: "<ul><li>Pw</li></ul><blockquote><hr><p>X1w</p></blockquote>",
    place: "before the rule by code",
    placed: "element:quote@0",
    write:
      "<ul><li>Pw</li></ul><hr /><blockquote><p></p><hr /><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><blockquote><p>k</p><hr /><p>X1w</p></blockquote>",
    by: "T2",
    base: "<ul><li>Pw</li></ul><blockquote></blockquote><hr /><blockquote><hr /><p>X1w</p></blockquote>",
  },
  {
    stored:
      "<blockquote><hr><p>X1w</p></blockquote><blockquote><hr><p>X2w</p></blockquote>",
    place: "before the last rule by code",
    placed: "element:quote@0",
    write:
      "<blockquote><hr /><p>X1w</p></blockquote><hr /><blockquote><p></p><hr /><p>X2w</p></blockquote>",
    caret: "element:paragraph@0",
    typed:
      "<blockquote><hr /><p>X1w</p></blockquote><hr /><blockquote><p>k</p><hr /><p>X2w</p></blockquote>",
    by: "T2",
    base: "<blockquote><hr /><p>X1w</p></blockquote><blockquote></blockquote><hr /><blockquote><hr /><p>X2w</p></blockquote>",
  },
  {
    stored: "<blockquote><hr><p>X1w</p></blockquote><p>Nw</p>",
    place: "Ctrl+A",
    placed: "element:quote@0|text:Nw@2",
    write: "<hr /><blockquote><p></p><hr /><p>X1w</p></blockquote><p>Nw</p>",
    caret: "element:paragraph@0",
    typed: "<hr /><blockquote><p>k</p><hr /><p>X1w</p></blockquote><p>Nw</p>",
    by: "T2",
    base: "<blockquote><hr /><p>X1w</p></blockquote><p>Nw</p><hr /><p></p>",
  },
  {
    stored: "<blockquote><hr><p>X1w</p></blockquote>",
    place: "Ctrl+A",
    placed: "element:quote@0|text:X1w@3",
    write: "<hr /><blockquote><p></p><hr /><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed: "<hr /><blockquote><p>k</p><hr /><p>X1w</p></blockquote>",
    by: "T2",
    base: "<blockquote><hr /></blockquote><hr /><blockquote><p>X1w</p></blockquote>",
  },
  {
    stored: LI("<blockquote><hr><p>X1w</p></blockquote>"),
    place: "before the rule by code",
    placed: "element:quote@0",
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p></p><hr /><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>k</p><hr /><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    by: "T2",
    base: "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><hr /><p>X1w</p></blockquote></li><li>Nw</li></ul>",
  },
  {
    stored: LI("<blockquote><hr><p>X1w</p></blockquote>"),
    place: "click X1w@0, ArrowLeft twice",
    placed: "element:quote@0",
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p></p><hr /><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>k</p><hr /><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    by: "T2",
    base: "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><hr /><p>X1w</p></blockquote></li><li>Nw</li></ul>",
  },
  {
    stored: LI("T0w<blockquote><hr><p>X1w</p></blockquote>"),
    place: "before the rule by code",
    placed: "element:quote@0",
    write:
      "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li><blockquote><p></p><hr /><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li><blockquote><p>k</p><hr /><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    by: "T2",
    base: "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li><blockquote><hr /><p>X1w</p></blockquote></li><li>Nw</li></ul>",
  },
  {
    stored: LI("T0w<blockquote><hr><p>X1w</p></blockquote>"),
    place: "click X1w@0, ArrowLeft twice",
    placed: "element:quote@0",
    write:
      "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li><blockquote><p></p><hr /><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li><blockquote><p>k</p><hr /><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    by: "T2",
    base: "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li><blockquote><hr /><p>X1w</p></blockquote></li><li>Nw</li></ul>",
  },
  {
    stored: LI("<blockquote><hr><p>X1w</p></blockquote>T2w"),
    place: "before the rule by code",
    placed: "element:quote@0",
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p></p><hr /><p>X1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>k</p><hr /><p>X1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    by: "T2",
    base: "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><hr /><p>X1w</p></blockquote>T2w</li><li>Nw</li></ul>",
  },
  {
    stored: "<blockquote><hr><hr><p>X1w</p></blockquote>",
    place: "before the rule by code",
    placed: "element:quote@0",
    write: "<hr /><blockquote><p></p><hr /><hr /><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed: "<hr /><blockquote><p>k</p><hr /><hr /><p>X1w</p></blockquote>",
    by: "T2",
    base: "<blockquote></blockquote><hr /><blockquote><hr /><hr /><p>X1w</p></blockquote>",
  },
  {
    stored: "<blockquote><p>X0w</p><hr><hr><p>X1w</p></blockquote>",
    place: "after the first rule by code",
    placed: "element:quote@2",
    write:
      "<blockquote><p>X0w</p><hr /></blockquote><hr /><blockquote><p></p><hr /><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed:
      "<blockquote><p>X0w</p><hr /></blockquote><hr /><blockquote><p>k</p><hr /><p>X1w</p></blockquote>",
    by: "U1, T2",
    base: "<blockquote><p>X0w</p><hr /></blockquote><hr /><blockquote><hr /><p>X1w</p></blockquote>",
  },
  {
    stored:
      "<p>Pw</p><blockquote><p>X0w</p><hr><hr><p>X1w</p></blockquote><p>Nw</p>",
    place: "after the first rule by code",
    placed: "element:quote@2",
    write:
      "<p>Pw</p><blockquote><p>X0w</p><hr /></blockquote><hr /><blockquote><p></p><hr /><p>X1w</p></blockquote><p>Nw</p>",
    caret: "element:paragraph@0",
    typed:
      "<p>Pw</p><blockquote><p>X0w</p><hr /></blockquote><hr /><blockquote><p>k</p><hr /><p>X1w</p></blockquote><p>Nw</p>",
    by: "U1, T2",
    base: "<p>Pw</p><blockquote><p>X0w</p><hr /></blockquote><hr /><blockquote><hr /><p>X1w</p></blockquote><p>Nw</p>",
  },
];

const titleOf = (cell: Cell, place = cell.place, by: string = cell.by) =>
  `${by}: Divider in ${cell.stored}, ${place}`;

const divide = (cell: Cell, place: Step, placed: string, title: string) =>
  test(title, async () => {
    await expectEdit({
      stored: cell.stored,
      place: then(place, async () => {
        expect(caretKey(), "the selection the place left").toBe(placed);
      }),
      action: button("Divider"),
      write: cell.write,
      caret: cell.caret,
      typed: cell.typed,
      source: cell.by,
    });
  });

describe("T2: Divider before a quote's leading rule leaves no empty quote", () => {
  for (const cell of CELLS) {
    const place = PLACES[cell.place];
    divide(cell, place, cell.placed, titleOf(cell));
  }
});

describe("U13: a range that starts before a quote's leading rule", () => {
  for (const cell of CELLS.filter((one) => one.place === "Ctrl+A")) {
    const [, end] = cell.placed.split("|");
    const [word, offset] = end.replace("text:", "").split("@");
    const start = { on: "quote", offset: 0 } as const;
    const last = { text: word, offset: Number(offset) };
    divide(
      cell,
      rangeBetween(start, last),
      cell.placed,
      titleOf(cell, "the same range by code", "U13, T2")
    );
    divide(
      cell,
      rangeBetween(last, start),
      `${end}|element:quote@0`,
      titleOf(cell, "the same range by code, reversed", "U13, T2")
    );
  }
});
