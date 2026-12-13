// R2, Task 18 (U14, D1 of the third independent check): Divider beside an
// empty paragraph of a quote. A quote is never split where one half would
// hold only empty paragraphs: they stay in the quote and the rule goes
// outside it on that side, before the quote where only empty paragraphs
// precede the caret's place, after it where only empty paragraphs follow
// (then U4's empty paragraph where nothing follows the quote). U5 stands
// for an empty paragraph with content on both sides in the quote, and for
// a quote whose only paragraph is empty (its rule after the quote). The
// six rows of the check's D1 table at its inputs, the second and third
// press of a repeated Divider, the quote at the root, in a plain item, a
// lined item and a nested list, ranges both ways and Ctrl+A. `presses` is
// the number of Divider presses the place makes before the one measured.
// `base` is `<base>`'s write for the record; `by` is "control" where
// `<base>` gives the cell's write, caret and letter.
import { userEvent } from "@vitest/browser/context";
import { expect } from "vitest";
import { rangeBetween } from "./rich-text-decorator-cells-divider-range";
import { at, beside, keys, type Step, then } from "./rich-text-line-test-kit";
import { editable, settle } from "./rich-text-test-harness";

/** A real click on the `nth` paragraph of a quote. */
const clickQuoteParagraph =
  (nth: number): Step =>
  async () => {
    const target =
      editable()!.querySelectorAll<HTMLElement>("blockquote p")[nth];
    expect(target, `quote paragraph ${nth}`).toBeDefined();
    await userEvent.click(target);
    await settle();
  };

/** A collapsed caret on the `nth` paragraph of the content at offset 0. */
const paragraphByCode = (nth: number): Step =>
  rangeBetween(
    { on: "paragraph", offset: 0, nth },
    { on: "paragraph", offset: 0, nth }
  );

export const QUOTE_EMPTY_PLACES: Record<string, Step> = {
  "click X1w@0, ArrowLeft twice": then(
    at("X1w", 0),
    keys("{ArrowLeft}{ArrowLeft}")
  ),
  "before the rule by code": beside("horizontalrule", "before"),
  "Ctrl+A": then(at("X1w", 1), keys("{Control>}a{/Control}")),
  "click X1w@0, Enter, ArrowUp": then(at("X1w", 0), keys("{Enter}{ArrowUp}")),
  "click X1w@0, ArrowLeft": then(at("X1w", 0), keys("{ArrowLeft}")),
  "click X1w@0": at("X1w", 0),
  "click the quote's first paragraph": clickQuoteParagraph(0),
  "paragraph 0 by code": paragraphByCode(0),
  "paragraph 1 by code": paragraphByCode(1),
  "paragraph 2 by code": paragraphByCode(2),
  "click Q0w end": at("Q0w"),
  "click Q0w end, ArrowDown": then(at("Q0w"), keys("{ArrowDown}")),
  "paragraph 0 to X1w@2 by code": rangeBetween(
    { on: "paragraph", offset: 0, nth: 0 },
    { text: "X1w", offset: 2 }
  ),
  "X1w@2 to paragraph 0 by code": rangeBetween(
    { text: "X1w", offset: 2 },
    { on: "paragraph", offset: 0, nth: 0 }
  ),
  "click X1w@2, Shift+ArrowUp": then(
    at("X1w", 2),
    keys("{Shift>}{ArrowUp}{/Shift}")
  ),
  "click the quote's first paragraph, Shift+ArrowDown": then(
    clickQuoteParagraph(0),
    keys("{Shift>}{ArrowDown}{/Shift}")
  ),
  "Q0w@3 to Nw@1 by code": rangeBetween(
    { text: "Q0w", offset: 3 },
    { text: "Nw", offset: 1 }
  ),
  "Nw@1 to Q0w@3 by code": rangeBetween(
    { text: "Nw", offset: 1 },
    { text: "Q0w", offset: 3 }
  ),
};

export type QuoteEmptyCell = {
  stored: string;
  place: string;
  /** Divider presses the place makes before the one measured. */
  presses: number;
  /** The selection before the press measured. */
  placed: string;
  write: string;
  caret: string;
  typed: string;
  by: string;
  /** `<base>`'s write and caret, for the record. */
  base: string;
  baseCaret: string;
};

export const QUOTE_EMPTY_CELLS: QuoteEmptyCell[] = [
  {
    stored: "<blockquote><hr><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft twice",
    presses: 1,
    placed: "element:paragraph@0",
    write: "<hr /><hr /><blockquote><p></p><hr /><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed: "<hr /><hr /><blockquote><p>k</p><hr /><p>X1w</p></blockquote>",
    by: "U14",
    base: "<blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote><hr /><p>X1w</p></blockquote>",
    baseCaret: "element:quote@0",
  },
  {
    stored: "<blockquote><hr><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft twice",
    presses: 2,
    placed: "element:paragraph@0",
    write: "<hr /><hr /><hr /><blockquote><p></p><hr /><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed:
      "<hr /><hr /><hr /><blockquote><p>k</p><hr /><p>X1w</p></blockquote>",
    by: "U14",
    base: "<blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote><hr /><p>X1w</p></blockquote>",
    baseCaret: "element:quote@0",
  },
  {
    stored: "<blockquote><hr><p>X1w</p></blockquote>",
    place: "before the rule by code",
    presses: 1,
    placed: "element:paragraph@0",
    write: "<hr /><hr /><blockquote><p></p><hr /><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed: "<hr /><hr /><blockquote><p>k</p><hr /><p>X1w</p></blockquote>",
    by: "U14",
    base: "<blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote><hr /><p>X1w</p></blockquote>",
    baseCaret: "element:quote@0",
  },
  {
    stored: "<blockquote><hr><p>X1w</p></blockquote>",
    place: "before the rule by code",
    presses: 2,
    placed: "element:paragraph@0",
    write: "<hr /><hr /><hr /><blockquote><p></p><hr /><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed:
      "<hr /><hr /><hr /><blockquote><p>k</p><hr /><p>X1w</p></blockquote>",
    by: "U14",
    base: "<blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote><hr /><p>X1w</p></blockquote>",
    baseCaret: "element:quote@0",
  },
  {
    stored: "<blockquote><hr><p>X1w</p></blockquote><p>Nw</p>",
    place: "Ctrl+A",
    presses: 1,
    placed: "element:paragraph@0",
    write:
      "<hr /><hr /><blockquote><p></p><hr /><p>X1w</p></blockquote><p>Nw</p>",
    caret: "element:paragraph@0",
    typed:
      "<hr /><hr /><blockquote><p>k</p><hr /><p>X1w</p></blockquote><p>Nw</p>",
    by: "U14, U13",
    base: "<blockquote><hr /><p>X1w</p></blockquote><p>Nw</p><hr /><p></p><hr /><p></p>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<blockquote><hr><p>X1w</p></blockquote><p>Nw</p>",
    place: "Ctrl+A",
    presses: 2,
    placed: "element:paragraph@0",
    write:
      "<hr /><hr /><hr /><blockquote><p></p><hr /><p>X1w</p></blockquote><p>Nw</p>",
    caret: "element:paragraph@0",
    typed:
      "<hr /><hr /><hr /><blockquote><p>k</p><hr /><p>X1w</p></blockquote><p>Nw</p>",
    by: "U14, U13",
    base: "<blockquote><hr /><p>X1w</p></blockquote><p>Nw</p><hr /><p></p><hr /><p></p><hr /><p></p>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<p>Pw</p><blockquote><hr><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft twice",
    presses: 1,
    placed: "element:paragraph@0",
    write:
      "<p>Pw</p><hr /><hr /><blockquote><p></p><hr /><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed:
      "<p>Pw</p><hr /><hr /><blockquote><p>k</p><hr /><p>X1w</p></blockquote>",
    by: "U14",
    base: "<p>Pw</p><blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote><hr /><p>X1w</p></blockquote>",
    baseCaret: "element:quote@0",
  },
  {
    stored: "<p>Pw</p><blockquote><p>X1w</p><p>X2w</p></blockquote><p>Nw</p>",
    place: "click X1w@0, Enter, ArrowUp",
    presses: 0,
    placed: "element:paragraph@0",
    write:
      "<p>Pw</p><hr /><blockquote><p></p><p>X1w</p><p>X2w</p></blockquote><p>Nw</p>",
    caret: "element:paragraph@0",
    typed:
      "<p>Pw</p><hr /><blockquote><p>k</p><p>X1w</p><p>X2w</p></blockquote><p>Nw</p>",
    by: "U14",
    base: "<p>Pw</p><blockquote></blockquote><hr /><blockquote><p></p><p>X1w</p><p>X2w</p></blockquote><p>Nw</p>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<p>Pw</p><blockquote><p>X1w</p><p>X2w</p></blockquote><p>Nw</p>",
    place: "click X1w@0, Enter, ArrowUp",
    presses: 1,
    placed: "element:paragraph@0",
    write:
      "<p>Pw</p><hr /><hr /><blockquote><p></p><p>X1w</p><p>X2w</p></blockquote><p>Nw</p>",
    caret: "element:paragraph@0",
    typed:
      "<p>Pw</p><hr /><hr /><blockquote><p>k</p><p>X1w</p><p>X2w</p></blockquote><p>Nw</p>",
    by: "U14",
    base: "<p>Pw</p><blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote><p></p><p>X1w</p><p>X2w</p></blockquote><p>Nw</p>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft",
    presses: 0,
    placed: "element:paragraph@0",
    write: "<hr /><blockquote><p></p><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed: "<hr /><blockquote><p>k</p><p>X1w</p></blockquote>",
    by: "U14",
    base: "<blockquote></blockquote><hr /><blockquote><p></p><p>X1w</p></blockquote>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft",
    presses: 1,
    placed: "element:paragraph@0",
    write: "<hr /><hr /><blockquote><p></p><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed: "<hr /><hr /><blockquote><p>k</p><p>X1w</p></blockquote>",
    by: "U14",
    base: "<blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote><p></p><p>X1w</p></blockquote>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft",
    presses: 2,
    placed: "element:paragraph@0",
    write: "<hr /><hr /><hr /><blockquote><p></p><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed: "<hr /><hr /><hr /><blockquote><p>k</p><p>X1w</p></blockquote>",
    by: "U14",
    base: "<blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote><p></p><p>X1w</p></blockquote>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click the quote's first paragraph",
    presses: 0,
    placed: "element:paragraph@0",
    write: "<hr /><blockquote><p></p><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed: "<hr /><blockquote><p>k</p><p>X1w</p></blockquote>",
    by: "U14",
    base: "<blockquote></blockquote><hr /><blockquote><p></p><p>X1w</p></blockquote>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "paragraph 0 by code",
    presses: 0,
    placed: "element:paragraph@0",
    write: "<hr /><blockquote><p></p><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed: "<hr /><blockquote><p>k</p><p>X1w</p></blockquote>",
    by: "U14",
    base: "<blockquote></blockquote><hr /><blockquote><p></p><p>X1w</p></blockquote>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click X1w@0",
    presses: 0,
    placed: "text:X1w@0",
    write: "<hr /><blockquote><p></p><p>X1w</p></blockquote>",
    caret: "text:X1w@0",
    typed: "<hr /><blockquote><p></p><p>kX1w</p></blockquote>",
    by: "U14",
    base: "<blockquote></blockquote><hr /><blockquote><p>X1w</p></blockquote>",
    baseCaret: "text:X1w@0",
  },
  {
    stored: "<p>Pw</p><blockquote><p></p><p>X1w</p></blockquote><p>Nw</p>",
    place: "click X1w@0, ArrowLeft",
    presses: 0,
    placed: "element:paragraph@0",
    write: "<p>Pw</p><hr /><blockquote><p></p><p>X1w</p></blockquote><p>Nw</p>",
    caret: "element:paragraph@0",
    typed:
      "<p>Pw</p><hr /><blockquote><p>k</p><p>X1w</p></blockquote><p>Nw</p>",
    by: "U14",
    base: "<p>Pw</p><blockquote></blockquote><hr /><blockquote><p></p><p>X1w</p></blockquote><p>Nw</p>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<blockquote><p></p><p></p><p>X1w</p></blockquote>",
    place: "paragraph 1 by code",
    presses: 0,
    placed: "element:paragraph@0",
    write: "<hr /><blockquote><p></p><p></p><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed: "<hr /><blockquote><p></p><p>k</p><p>X1w</p></blockquote>",
    by: "U14",
    base: "<blockquote></blockquote><hr /><blockquote><p></p><p>X1w</p></blockquote>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<blockquote><p></p><p></p><p>X1w</p></blockquote>",
    place: "paragraph 0 by code",
    presses: 0,
    placed: "element:paragraph@0",
    write: "<hr /><blockquote><p></p><p></p><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed: "<hr /><blockquote><p>k</p><p></p><p>X1w</p></blockquote>",
    by: "U14",
    base: "<blockquote></blockquote><hr /><blockquote><p></p><p></p><p>X1w</p></blockquote>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<blockquote><p>Q0w</p><p></p></blockquote><p>Nw</p>",
    place: "click Q0w end",
    presses: 0,
    placed: "text:Q0w@3",
    write: "<blockquote><p>Q0w</p><p></p></blockquote><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed: "<blockquote><p>Q0w</p><p></p></blockquote><hr /><p>kNw</p>",
    by: "U14",
    base: "<blockquote></blockquote><hr /><blockquote><p>Q0w</p><p></p></blockquote><p>Nw</p>",
    baseCaret: "text:Q0w@0",
  },
  {
    stored: "<blockquote><p>Q0w</p><p></p></blockquote><p>Nw</p>",
    place: "click Q0w end",
    presses: 1,
    placed: "text:Nw@0",
    write: "<blockquote><p>Q0w</p><p></p></blockquote><hr /><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed: "<blockquote><p>Q0w</p><p></p></blockquote><hr /><hr /><p>kNw</p>",
    by: "U14",
    base: "<blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote><p>Q0w</p><p></p></blockquote><p>Nw</p>",
    baseCaret: "text:Q0w@0",
  },
  {
    stored: "<blockquote><p>Q0w</p><p></p></blockquote><p>Nw</p>",
    place: "click Q0w end, ArrowDown",
    presses: 0,
    placed: "element:paragraph@0",
    write: "<blockquote><p>Q0w</p><p></p></blockquote><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed: "<blockquote><p>Q0w</p><p></p></blockquote><hr /><p>kNw</p>",
    by: "U14",
    base: "<blockquote><p>Q0w</p></blockquote><hr /><blockquote></blockquote><p>Nw</p>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<blockquote><p>Q0w</p><p></p></blockquote><p>Nw</p>",
    place: "click Q0w end, ArrowDown",
    presses: 1,
    placed: "text:Nw@0",
    write: "<blockquote><p>Q0w</p><p></p></blockquote><hr /><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed: "<blockquote><p>Q0w</p><p></p></blockquote><hr /><hr /><p>kNw</p>",
    by: "U14",
    base: "<blockquote><p>Q0w</p></blockquote><hr /><blockquote></blockquote><hr /><blockquote></blockquote><p>Nw</p>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<blockquote><p>Q0w</p><p></p></blockquote>",
    place: "click Q0w end",
    presses: 0,
    placed: "text:Q0w@3",
    write: "<blockquote><p>Q0w</p><p></p></blockquote><hr /><p></p>",
    caret: "element:paragraph@0",
    typed: "<blockquote><p>Q0w</p><p></p></blockquote><hr /><p>k</p>",
    by: "U14",
    base: "<blockquote></blockquote><hr /><blockquote><p>Q0w</p><p></p></blockquote>",
    baseCaret: "text:Q0w@0",
  },
  {
    stored: "<blockquote><p>Q0w</p><p></p></blockquote>",
    place: "click Q0w end, ArrowDown",
    presses: 0,
    placed: "element:paragraph@0",
    write: "<blockquote><p>Q0w</p><p></p></blockquote><hr /><p></p>",
    caret: "element:paragraph@0",
    typed: "<blockquote><p>Q0w</p><p></p></blockquote><hr /><p>k</p>",
    by: "U14",
    base: "<blockquote><p>Q0w</p></blockquote><hr /><blockquote></blockquote>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<blockquote><p>Q0w</p><p></p><p></p></blockquote><p>Nw</p>",
    place: "paragraph 1 by code",
    presses: 0,
    placed: "element:paragraph@0",
    write: "<blockquote><p>Q0w</p><p></p><p></p></blockquote><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed: "<blockquote><p>Q0w</p><p></p><p></p></blockquote><hr /><p>kNw</p>",
    by: "U14",
    base: "<blockquote><p>Q0w</p></blockquote><hr /><blockquote></blockquote><p>Nw</p>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<p>Pw</p><blockquote><p></p><p></p></blockquote><p>Nw</p>",
    place: "paragraph 1 by code",
    presses: 0,
    placed: "element:paragraph@0",
    write: "<p>Pw</p><hr /><blockquote></blockquote><p>Nw</p>",
    caret: "element:paragraph@0",
    typed: "<p>Pw</p><hr /><blockquote><p>k</p><p></p></blockquote><p>Nw</p>",
    by: "U14",
    base: "<p>Pw</p><blockquote></blockquote><hr /><blockquote></blockquote><p>Nw</p>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<p>Pw</p><blockquote><p></p><p></p></blockquote><p>Nw</p>",
    place: "paragraph 2 by code",
    presses: 0,
    placed: "element:paragraph@0",
    write: "<p>Pw</p><blockquote></blockquote><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed: "<p>Pw</p><blockquote></blockquote><hr /><p>kNw</p>",
    by: "U14",
    base: "<p>Pw</p><blockquote></blockquote><hr /><blockquote></blockquote><p>Nw</p>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<p>Pw</p><blockquote><p></p></blockquote><p>Nw</p>",
    place: "paragraph 1 by code",
    presses: 0,
    placed: "element:paragraph@0",
    write: "<p>Pw</p><blockquote></blockquote><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed: "<p>Pw</p><blockquote></blockquote><hr /><p>kNw</p>",
    by: "U5",
    base: "<p>Pw</p><blockquote></blockquote><hr /><blockquote></blockquote><p>Nw</p>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<p>Pw</p><blockquote><p></p></blockquote>",
    place: "paragraph 1 by code",
    presses: 0,
    placed: "element:paragraph@0",
    write: "<p>Pw</p><blockquote></blockquote><hr /><p></p>",
    caret: "element:paragraph@0",
    typed: "<p>Pw</p><blockquote></blockquote><hr /><p>k</p>",
    by: "U5",
    base: "<p>Pw</p><blockquote></blockquote><hr /><blockquote></blockquote>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<blockquote><p>X0w</p><p></p><p>X1w</p></blockquote>",
    place: "paragraph 1 by code",
    presses: 0,
    placed: "element:paragraph@0",
    write:
      "<blockquote><p>X0w</p><p></p></blockquote><hr /><blockquote><p>X1w</p></blockquote>",
    caret: "text:X1w@0",
    typed:
      "<blockquote><p>X0w</p><p></p></blockquote><hr /><blockquote><p>kX1w</p></blockquote>",
    by: "U5",
    base: "<blockquote><p>X0w</p></blockquote><hr /><blockquote><p></p><p>X1w</p></blockquote>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><hr><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    place: "click X1w@0, ArrowLeft twice",
    presses: 1,
    placed: "element:paragraph@0",
    write:
      "<ul><li>Pw</li></ul><hr /><hr /><ul><li><blockquote><p></p><hr /><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><hr /><ul><li><blockquote><p>k</p><hr /><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    by: "U14",
    base: "<ul><li>Pw</li></ul><hr /><hr /><ul><li><blockquote><hr /><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    baseCaret: "element:quote@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><hr><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    place: "click X1w@0, ArrowLeft twice",
    presses: 2,
    placed: "element:paragraph@0",
    write:
      "<ul><li>Pw</li></ul><hr /><hr /><hr /><ul><li><blockquote><p></p><hr /><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><hr /><hr /><ul><li><blockquote><p>k</p><hr /><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    by: "U14",
    base: "<ul><li>Pw</li></ul><hr /><hr /><hr /><ul><li><blockquote><hr /><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    baseCaret: "element:quote@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p></p><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    place: "click X1w@0, ArrowLeft",
    presses: 0,
    placed: "element:paragraph@0",
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p></p><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>k</p><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
    base: "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p></p><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p></p><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    place: "click X1w@0, ArrowLeft",
    presses: 1,
    placed: "element:paragraph@0",
    write:
      "<ul><li>Pw</li></ul><hr /><hr /><ul><li><blockquote><p></p><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><hr /><ul><li><blockquote><p>k</p><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
    base: "<ul><li>Pw</li></ul><hr /><hr /><ul><li><blockquote><p></p><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p><p></p></blockquote></li><li>Nw</li></ul>",
    place: "click Q0w end",
    presses: 0,
    placed: "text:Q0w@3",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p><p></p></blockquote></li></ul><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p><p></p></blockquote></li></ul><hr /><ul><li>kNw</li></ul>",
    by: "U14",
    base: "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote></li></ul><hr /><ul><li></li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><hr><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    place: "click X1w@0, ArrowLeft twice",
    presses: 1,
    placed: "element:paragraph@0",
    write:
      "<ul><li>Pw</li><li>T0w</li></ul><hr /><hr /><ul><li><blockquote><p></p><hr /><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li><li>T0w</li></ul><hr /><hr /><ul><li><blockquote><p>k</p><hr /><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    by: "U14",
    base: "<ul><li>Pw</li><li>T0w</li></ul><hr /><hr /><ul><li><blockquote><hr /><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    baseCaret: "element:quote@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p></p><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    place: "click X1w@0, ArrowLeft",
    presses: 0,
    placed: "element:paragraph@0",
    write:
      "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li><blockquote><p></p><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li><blockquote><p>k</p><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
    base: "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li><blockquote><p></p><p>X1w</p></blockquote></li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p><p></p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "click Q0w end",
    presses: 0,
    placed: "text:Q0w@3",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p><p></p></blockquote></li></ul><hr /><ul><li>T2w</li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p><p></p></blockquote></li></ul><hr /><ul><li>kT2w</li><li>Nw</li></ul>",
    by: "U14",
    base: "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote></li></ul><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Aw<ul><li><blockquote><hr><p>X1w</p></blockquote></li></ul></li></ul>",
    place: "click X1w@0, ArrowLeft twice",
    presses: 1,
    placed: "element:paragraph@0",
    write:
      "<ul><li>Aw</li></ul><hr /><hr /><ul><li><ul><li><blockquote><p></p><hr /><p>X1w</p></blockquote></li></ul></li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Aw</li></ul><hr /><hr /><ul><li><ul><li><blockquote><p>k</p><hr /><p>X1w</p></blockquote></li></ul></li></ul>",
    by: "U14",
    base: "<ul><li>Aw</li></ul><hr /><hr /><ul><li><ul><li><blockquote><hr /><p>X1w</p></blockquote></li></ul></li></ul>",
    baseCaret: "element:quote@0",
  },
  {
    stored:
      "<ul><li>Aw<ul><li><blockquote><p></p><p>X1w</p></blockquote></li></ul></li></ul>",
    place: "click X1w@0, ArrowLeft",
    presses: 0,
    placed: "element:paragraph@0",
    write:
      "<ul><li>Aw</li></ul><hr /><ul><li><ul><li><blockquote><p></p><p>X1w</p></blockquote></li></ul></li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Aw</li></ul><hr /><ul><li><ul><li><blockquote><p>k</p><p>X1w</p></blockquote></li></ul></li></ul>",
    by: "control",
    base: "<ul><li>Aw</li></ul><hr /><ul><li><ul><li><blockquote><p></p><p>X1w</p></blockquote></li></ul></li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Aw<ul><li><blockquote><p>Q0w</p><p></p></blockquote></li></ul></li><li>Nw</li></ul>",
    place: "click Q0w end",
    presses: 0,
    placed: "text:Q0w@3",
    write:
      "<ul><li>Aw<ul><li><blockquote><p>Q0w</p><p></p></blockquote></li></ul></li></ul><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed:
      "<ul><li>Aw<ul><li><blockquote><p>Q0w</p><p></p></blockquote></li></ul></li></ul><hr /><ul><li>kNw</li></ul>",
    by: "U14",
    base: "<ul><li>Aw<ul><li><blockquote><p>Q0w</p></blockquote></li></ul></li></ul><hr /><ul><li><ul><li></li></ul></li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "paragraph 0 to X1w@2 by code",
    presses: 0,
    placed: "element:paragraph@0|text:X1w@2",
    write: "<hr /><blockquote><p></p><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed: "<hr /><blockquote><p>k</p><p>X1w</p></blockquote>",
    by: "U14, U13",
    base: "<blockquote><p></p><p>X1</p></blockquote><hr /><blockquote><p>w</p></blockquote>",
    baseCaret: "text:w@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "X1w@2 to paragraph 0 by code",
    presses: 0,
    placed: "text:X1w@2|element:paragraph@0",
    write: "<hr /><blockquote><p></p><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed: "<hr /><blockquote><p>k</p><p>X1w</p></blockquote>",
    by: "U14, U13",
    base: "<blockquote></blockquote><hr /><blockquote><p></p><p>X1w</p></blockquote>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click X1w@2, Shift+ArrowUp",
    presses: 0,
    placed: "text:X1w@2|element:paragraph@0",
    write: "<hr /><blockquote><p></p><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed: "<hr /><blockquote><p>k</p><p>X1w</p></blockquote>",
    by: "U14, U13",
    base: "<blockquote></blockquote><hr /><blockquote><p></p><p>X1w</p></blockquote>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click the quote's first paragraph, Shift+ArrowDown",
    presses: 0,
    placed: "element:paragraph@0|text:X1w@0",
    write: "<hr /><blockquote><p></p><p>X1w</p></blockquote>",
    caret: "element:paragraph@0",
    typed: "<hr /><blockquote><p>k</p><p>X1w</p></blockquote>",
    by: "U14, U13",
    base: "<blockquote></blockquote><hr /><blockquote><p>X1w</p></blockquote>",
    baseCaret: "text:X1w@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote><p>Nw</p>",
    place: "Ctrl+A",
    presses: 0,
    placed: "element:paragraph@0|text:Nw@2",
    write: "<hr /><blockquote><p></p><p>X1w</p></blockquote><p>Nw</p>",
    caret: "element:paragraph@0",
    typed: "<hr /><blockquote><p>k</p><p>X1w</p></blockquote><p>Nw</p>",
    by: "U14, U13",
    base: "<blockquote><p></p><p>X1w</p></blockquote><p>Nw</p><hr /><p></p>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<blockquote><p>Q0w</p><p></p></blockquote><p>Nw</p>",
    place: "Q0w@3 to Nw@1 by code",
    presses: 0,
    placed: "text:Q0w@3|text:Nw@1",
    write: "<blockquote><p>Q0w</p><p></p></blockquote><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed: "<blockquote><p>Q0w</p><p></p></blockquote><hr /><p>kNw</p>",
    by: "U14, U13",
    base: "<blockquote><p>Q0w</p><p></p></blockquote><p>N</p><hr /><p>w</p>",
    baseCaret: "text:w@0",
  },
  {
    stored: "<blockquote><p>Q0w</p><p></p></blockquote><p>Nw</p>",
    place: "Nw@1 to Q0w@3 by code",
    presses: 0,
    placed: "text:Nw@1|text:Q0w@3",
    write: "<blockquote><p>Q0w</p><p></p></blockquote><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed: "<blockquote><p>Q0w</p><p></p></blockquote><hr /><p>kNw</p>",
    by: "U14, U13",
    base: "<blockquote></blockquote><hr /><blockquote><p>Q0w</p><p></p></blockquote><p>Nw</p>",
    baseCaret: "text:Q0w@0",
  },
];
