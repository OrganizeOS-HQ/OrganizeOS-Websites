// R2, Task 19 (U16 and U17, F2 and F3 of the fourth independent check):
// Divider beside a quote's empty blocks.
//
// U16: U14 covers every empty block at a quote's edge, not only an empty
// paragraph. An empty heading or an empty code block there (made by Block
// type on a quote's empty paragraph) stays in the quote, and the rule goes
// outside the quote on that side: before it, the caret where it was; after
// it, the caret at the start of what follows. The four rows of the check's
// F2 table with Heading 3 and with Code, the second and third press, and
// ranges both ways.
//
// U17: Divider never splits off a list item half that holds nothing but a
// quote of only empty blocks. The quote stays with the item's text and the
// rule goes at the item's boundary on that side: before the item when that
// half would be the first (the caret where it was), after it when it would
// be the last (the caret at the start of what follows). The three rows of
// the check's F3 table, their mirrors, an ordered list, and an empty
// heading or code block in such a quote. A quote of only empty blocks alone
// in its item keeps U5's form, and so does one with the item's text on both
// sides (the rule directly after the quote); both are titled "U5", as
// `<base>` writes them otherwise.
//
// `presses` is the number of Divider presses made after the place, before
// the one measured. `base` is `<base>`'s write for the record; `by` is
// "control" where `<base>` gives the cell's write, caret and letter.
import { userEvent } from "@vitest/browser/context";
import { expect } from "vitest";
import { rangeBetween } from "./rich-text-decorator-cells-divider-range";
import {
  at,
  blockType,
  keys,
  type Step,
  then,
} from "./rich-text-line-test-kit";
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

/** A collapsed caret at offset 0 of the `nth` node of type `on`. */
const caretOn = (on: string, nth = 0): Step =>
  rangeBetween({ on, offset: 0, nth }, { on, offset: 0, nth });

/** The Block type commands that make an empty block other than a paragraph. */
export const KINDS = { "Heading 3": "heading", Code: "code" } as const;
export type Kind = keyof typeof KINDS;

/** U16's places, each after Block type `kind` on the quote's empty paragraph. */
export const quoteBlockPlaces = (kind: Kind): Record<string, Step> => {
  const on = KINDS[kind];
  return {
    [`click X1w@0, ArrowLeft, ${kind}`]: then(
      at("X1w", 0),
      keys("{ArrowLeft}"),
      blockType(kind)
    ),
    [`click X1w@0, ArrowLeft, ${kind}, click X1w@0`]: then(
      at("X1w", 0),
      keys("{ArrowLeft}"),
      blockType(kind),
      at("X1w", 0)
    ),
    [`click X1w@0, ArrowLeft, ${kind}, Ctrl+A`]: then(
      at("X1w", 0),
      keys("{ArrowLeft}"),
      blockType(kind),
      keys("{Control>}a{/Control}")
    ),
    [`click X1w@0, ArrowLeft, ${kind}, ${on} to X1w@2 by code`]: then(
      at("X1w", 0),
      keys("{ArrowLeft}"),
      blockType(kind),
      rangeBetween({ on, offset: 0 }, { text: "X1w", offset: 2 })
    ),
    [`click X1w@0, ArrowLeft, ${kind}, X1w@2 to ${on} by code`]: then(
      at("X1w", 0),
      keys("{ArrowLeft}"),
      blockType(kind),
      rangeBetween({ text: "X1w", offset: 2 }, { on, offset: 0 })
    ),
    [`click Q0w end, ArrowRight, ${kind}, click Q0w end`]: then(
      at("Q0w"),
      keys("{ArrowRight}"),
      blockType(kind),
      at("Q0w")
    ),
    [`click Q0w end, ArrowRight, ${kind}, Q0w@3 to Nw@1 by code`]: then(
      at("Q0w"),
      keys("{ArrowRight}"),
      blockType(kind),
      rangeBetween({ text: "Q0w", offset: 3 }, { text: "Nw", offset: 1 })
    ),
    [`click Q0w end, ArrowRight, ${kind}, Nw@1 to Q0w@3 by code`]: then(
      at("Q0w"),
      keys("{ArrowRight}"),
      blockType(kind),
      rangeBetween({ text: "Nw", offset: 1 }, { text: "Q0w", offset: 3 })
    ),
    [`click X1w@0, Enter, ArrowUp, ${kind}`]: then(
      at("X1w", 0),
      keys("{Enter}{ArrowUp}"),
      blockType(kind)
    ),
    [`click X1w@0, Enter, ArrowUp, ${kind}, ${on} to X2w@1 by code`]: then(
      at("X1w", 0),
      keys("{Enter}{ArrowUp}"),
      blockType(kind),
      rangeBetween({ on, offset: 0 }, { text: "X2w", offset: 1 })
    ),
    [`click X1w@0, Enter, ArrowUp, ${kind}, X2w@1 to ${on} by code`]: then(
      at("X1w", 0),
      keys("{Enter}{ArrowUp}"),
      blockType(kind),
      rangeBetween({ text: "X2w", offset: 1 }, { on, offset: 0 })
    ),
    [`paragraph 0 by code, ${kind}, T0w@3 by code`]: then(
      caretOn("paragraph"),
      blockType(kind),
      rangeBetween({ text: "T0w", offset: 3 }, { text: "T0w", offset: 3 })
    ),
  };
};

export const QUOTE_BLOCK_PLACES: Record<string, Step> = {
  ...quoteBlockPlaces("Heading 3"),
  ...quoteBlockPlaces("Code"),
  "click X1w end, Shift+Home, Backspace": then(
    at("X1w"),
    keys("{Shift>}{Home}{/Shift}{Backspace}")
  ),
  "click X1w end, Shift+Home, Backspace, click T2w@0": then(
    at("X1w"),
    keys("{Shift>}{Home}{/Shift}{Backspace}"),
    at("T2w", 0)
  ),
  "click X1w end, Shift+Home, Backspace, paragraph 0 to T2w@1 by code": then(
    at("X1w"),
    keys("{Shift>}{Home}{/Shift}{Backspace}"),
    rangeBetween({ on: "paragraph", offset: 0 }, { text: "T2w", offset: 1 })
  ),
  "click X1w end, Shift+Home, Backspace, T2w@1 to paragraph 0 by code": then(
    at("X1w"),
    keys("{Shift>}{Home}{/Shift}{Backspace}"),
    rangeBetween({ text: "T2w", offset: 1 }, { on: "paragraph", offset: 0 })
  ),
  "T0w@3 by code": rangeBetween(
    { text: "T0w", offset: 3 },
    { text: "T0w", offset: 3 }
  ),
  "click T0w end": at("T0w"),
  "T0w@3 to paragraph 0 by code": rangeBetween(
    { text: "T0w", offset: 3 },
    { on: "paragraph", offset: 0 }
  ),
  "paragraph 0 to T0w@3 by code": rangeBetween(
    { on: "paragraph", offset: 0 },
    { text: "T0w", offset: 3 }
  ),
  "paragraph 0 by code": caretOn("paragraph", 0),
  "paragraph 1 by code": caretOn("paragraph", 1),
  "click the quote's first paragraph": clickQuoteParagraph(0),
  "T2w@0 by code": rangeBetween(
    { text: "T2w", offset: 0 },
    { text: "T2w", offset: 0 }
  ),
  "click T2w@0": at("T2w", 0),
};

export type QuoteBlockCell = {
  stored: string;
  place: string;
  /** Divider presses made after the place, before the one measured. */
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

export const QUOTE_BLOCK_CELLS: QuoteBlockCell[] = [
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft, Heading 3",
    presses: 0,
    placed: "element:heading@0",
    write: "<hr /><blockquote><h3></h3><p>X1w</p></blockquote>",
    caret: "element:heading@0",
    typed: "<hr /><blockquote><h3>k</h3><p>X1w</p></blockquote>",
    by: "U16",
    base: "<blockquote></blockquote><hr /><blockquote><h3></h3><p>X1w</p></blockquote>",
    baseCaret: "element:heading@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft, Heading 3",
    presses: 1,
    placed: "element:heading@0",
    write: "<hr /><hr /><blockquote><h3></h3><p>X1w</p></blockquote>",
    caret: "element:heading@0",
    typed: "<hr /><hr /><blockquote><h3>k</h3><p>X1w</p></blockquote>",
    by: "U16",
    base: "<blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote><h3></h3><p>X1w</p></blockquote>",
    baseCaret: "element:heading@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft, Heading 3",
    presses: 2,
    placed: "element:heading@0",
    write: "<hr /><hr /><hr /><blockquote><h3></h3><p>X1w</p></blockquote>",
    caret: "element:heading@0",
    typed: "<hr /><hr /><hr /><blockquote><h3>k</h3><p>X1w</p></blockquote>",
    by: "U16",
    base: "<blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote><h3></h3><p>X1w</p></blockquote>",
    baseCaret: "element:heading@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft, Heading 3, click X1w@0",
    presses: 0,
    placed: "text:X1w@0",
    write: "<hr /><blockquote><h3></h3><p>X1w</p></blockquote>",
    caret: "text:X1w@0",
    typed: "<hr /><blockquote><h3></h3><p>kX1w</p></blockquote>",
    by: "U16",
    base: "<blockquote></blockquote><hr /><blockquote><p>X1w</p></blockquote>",
    baseCaret: "text:X1w@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft, Heading 3, click X1w@0",
    presses: 1,
    placed: "text:X1w@0",
    write: "<hr /><hr /><blockquote><h3></h3><p>X1w</p></blockquote>",
    caret: "text:X1w@0",
    typed: "<hr /><hr /><blockquote><h3></h3><p>kX1w</p></blockquote>",
    by: "U16",
    base: "<blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote><p>X1w</p></blockquote>",
    baseCaret: "text:X1w@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft, Heading 3, Ctrl+A",
    presses: 0,
    placed: "element:heading@0|text:X1w@3",
    write: "<hr /><blockquote><h3></h3><p>X1w</p></blockquote>",
    caret: "element:heading@0",
    typed: "<hr /><blockquote><h3>k</h3><p>X1w</p></blockquote>",
    by: "U16",
    base: "<blockquote></blockquote><hr /><blockquote><p>X1w</p></blockquote>",
    baseCaret: "text:X1w@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft, Heading 3, heading to X1w@2 by code",
    presses: 0,
    placed: "element:heading@0|text:X1w@2",
    write: "<hr /><blockquote><h3></h3><p>X1w</p></blockquote>",
    caret: "element:heading@0",
    typed: "<hr /><blockquote><h3>k</h3><p>X1w</p></blockquote>",
    by: "U16",
    base: "<blockquote><h3></h3><p>X1</p></blockquote><hr /><blockquote><p>w</p></blockquote>",
    baseCaret: "text:w@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft, Heading 3, X1w@2 to heading by code",
    presses: 0,
    placed: "text:X1w@2|element:heading@0",
    write: "<hr /><blockquote><h3></h3><p>X1w</p></blockquote>",
    caret: "element:heading@0",
    typed: "<hr /><blockquote><h3>k</h3><p>X1w</p></blockquote>",
    by: "U16",
    base: "<blockquote></blockquote><hr /><blockquote><h3></h3><p>X1w</p></blockquote>",
    baseCaret: "element:heading@0",
  },
  {
    stored: "<blockquote><p>Q0w</p><p></p></blockquote><p>Nw</p>",
    place: "click Q0w end, ArrowRight, Heading 3, click Q0w end",
    presses: 0,
    placed: "text:Q0w@3",
    write: "<blockquote><p>Q0w</p><h3></h3></blockquote><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed: "<blockquote><p>Q0w</p><h3></h3></blockquote><hr /><p>kNw</p>",
    by: "U16",
    base: "<blockquote></blockquote><hr /><blockquote><p>Q0w</p><h3></h3></blockquote><p>Nw</p>",
    baseCaret: "text:Q0w@0",
  },
  {
    stored: "<blockquote><p>Q0w</p><p></p></blockquote><p>Nw</p>",
    place: "click Q0w end, ArrowRight, Heading 3, click Q0w end",
    presses: 1,
    placed: "text:Nw@0",
    write: "<blockquote><p>Q0w</p><h3></h3></blockquote><hr /><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed: "<blockquote><p>Q0w</p><h3></h3></blockquote><hr /><hr /><p>kNw</p>",
    by: "U16",
    base: "<blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote><p>Q0w</p><h3></h3></blockquote><p>Nw</p>",
    baseCaret: "text:Q0w@0",
  },
  {
    stored: "<blockquote><p>Q0w</p><p></p></blockquote><p>Nw</p>",
    place: "click Q0w end, ArrowRight, Heading 3, Q0w@3 to Nw@1 by code",
    presses: 0,
    placed: "text:Q0w@3|text:Nw@1",
    write: "<blockquote><p>Q0w</p><h3></h3></blockquote><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed: "<blockquote><p>Q0w</p><h3></h3></blockquote><hr /><p>kNw</p>",
    by: "U16",
    base: "<blockquote><p>Q0w</p><h3></h3></blockquote><p>N</p><hr /><p>w</p>",
    baseCaret: "text:w@0",
  },
  {
    stored: "<blockquote><p>Q0w</p><p></p></blockquote><p>Nw</p>",
    place: "click Q0w end, ArrowRight, Heading 3, Nw@1 to Q0w@3 by code",
    presses: 0,
    placed: "text:Nw@1|text:Q0w@3",
    write: "<blockquote><p>Q0w</p><h3></h3></blockquote><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed: "<blockquote><p>Q0w</p><h3></h3></blockquote><hr /><p>kNw</p>",
    by: "U16",
    base: "<blockquote></blockquote><hr /><blockquote><p>Q0w</p><h3></h3></blockquote><p>Nw</p>",
    baseCaret: "text:Q0w@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    place: "click X1w@0, Enter, ArrowUp, Heading 3",
    presses: 0,
    placed: "element:heading@0",
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><h3></h3><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:heading@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><h3>k</h3><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
    base: "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><h3></h3><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    baseCaret: "element:heading@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    place: "click X1w@0, Enter, ArrowUp, Heading 3",
    presses: 1,
    placed: "element:heading@0",
    write:
      "<ul><li>Pw</li></ul><hr /><hr /><ul><li><blockquote><h3></h3><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:heading@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><hr /><ul><li><blockquote><h3>k</h3><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
    base: "<ul><li>Pw</li></ul><hr /><hr /><ul><li><blockquote><h3></h3><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    baseCaret: "element:heading@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    place: "click X1w@0, Enter, ArrowUp, Heading 3",
    presses: 2,
    placed: "element:heading@0",
    write:
      "<ul><li>Pw</li></ul><hr /><hr /><hr /><ul><li><blockquote><h3></h3><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:heading@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><hr /><hr /><ul><li><blockquote><h3>k</h3><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
    base: "<ul><li>Pw</li></ul><hr /><hr /><hr /><ul><li><blockquote><h3></h3><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    baseCaret: "element:heading@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    place: "click X1w@0, Enter, ArrowUp, Heading 3, heading to X2w@1 by code",
    presses: 0,
    placed: "element:heading@0|text:X2w@1",
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><h3></h3><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:heading@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><h3>k</h3><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    by: "U16",
    base: "<ul><li>Pw</li><li><blockquote><h3></h3><p>X1w</p><p>X</p></blockquote></li></ul><hr /><ul><li><blockquote><p>2w</p></blockquote></li><li>Nw</li></ul>",
    baseCaret: "text:2w@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    place: "click X1w@0, Enter, ArrowUp, Heading 3, X2w@1 to heading by code",
    presses: 0,
    placed: "text:X2w@1|element:heading@0",
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><h3></h3><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:heading@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><h3>k</h3><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    by: "U16",
    base: "<ul><li>Pw</li><li></li></ul><hr /><ul><li><blockquote><h3></h3><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    baseCaret: "element:heading@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p></p></blockquote></li><li>Nw</li></ul>",
    place: "paragraph 0 by code, Heading 3, T0w@3 by code",
    presses: 0,
    placed: "text:T0w@3",
    write:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>kNw</li></ul>",
    by: "U17",
    base: "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li></li><li>Nw</li></ul>",
    baseCaret: "element:heading@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft, Code",
    presses: 0,
    placed: "element:code@0",
    write: "<hr /><blockquote><pre><code></code></pre><p>X1w</p></blockquote>",
    caret: "element:code@0",
    typed: "<hr /><blockquote><pre><code>k</code></pre><p>X1w</p></blockquote>",
    by: "U16",
    base: "<blockquote></blockquote><hr /><blockquote><pre><code></code></pre><p>X1w</p></blockquote>",
    baseCaret: "element:code@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft, Code",
    presses: 1,
    placed: "element:code@0",
    write:
      "<hr /><hr /><blockquote><pre><code></code></pre><p>X1w</p></blockquote>",
    caret: "element:code@0",
    typed:
      "<hr /><hr /><blockquote><pre><code>k</code></pre><p>X1w</p></blockquote>",
    by: "U16",
    base: "<blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote><pre><code></code></pre><p>X1w</p></blockquote>",
    baseCaret: "element:code@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft, Code",
    presses: 2,
    placed: "element:code@0",
    write:
      "<hr /><hr /><hr /><blockquote><pre><code></code></pre><p>X1w</p></blockquote>",
    caret: "element:code@0",
    typed:
      "<hr /><hr /><hr /><blockquote><pre><code>k</code></pre><p>X1w</p></blockquote>",
    by: "U16",
    base: "<blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote><pre><code></code></pre><p>X1w</p></blockquote>",
    baseCaret: "element:code@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft, Code, click X1w@0",
    presses: 0,
    placed: "text:X1w@0",
    write: "<hr /><blockquote><pre><code></code></pre><p>X1w</p></blockquote>",
    caret: "text:X1w@0",
    typed: "<hr /><blockquote><pre><code></code></pre><p>kX1w</p></blockquote>",
    by: "U16",
    base: "<blockquote></blockquote><hr /><blockquote><p>X1w</p></blockquote>",
    baseCaret: "text:X1w@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft, Code, click X1w@0",
    presses: 1,
    placed: "text:X1w@0",
    write:
      "<hr /><hr /><blockquote><pre><code></code></pre><p>X1w</p></blockquote>",
    caret: "text:X1w@0",
    typed:
      "<hr /><hr /><blockquote><pre><code></code></pre><p>kX1w</p></blockquote>",
    by: "U16",
    base: "<blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote><p>X1w</p></blockquote>",
    baseCaret: "text:X1w@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft, Code, Ctrl+A",
    presses: 0,
    placed: "element:code@0|text:X1w@3",
    write: "<hr /><blockquote><pre><code></code></pre><p>X1w</p></blockquote>",
    caret: "element:code@0",
    typed: "<hr /><blockquote><pre><code>k</code></pre><p>X1w</p></blockquote>",
    by: "U16",
    base: "<blockquote></blockquote><hr /><blockquote><p>X1w</p></blockquote>",
    baseCaret: "text:X1w@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft, Code, code to X1w@2 by code",
    presses: 0,
    placed: "element:code@0|text:X1w@2",
    write: "<hr /><blockquote><pre><code></code></pre><p>X1w</p></blockquote>",
    caret: "element:code@0",
    typed: "<hr /><blockquote><pre><code>k</code></pre><p>X1w</p></blockquote>",
    by: "U16",
    base: "<blockquote><pre><code></code></pre><p>X1</p></blockquote><hr /><blockquote><p>w</p></blockquote>",
    baseCaret: "text:w@0",
  },
  {
    stored: "<blockquote><p></p><p>X1w</p></blockquote>",
    place: "click X1w@0, ArrowLeft, Code, X1w@2 to code by code",
    presses: 0,
    placed: "text:X1w@2|element:code@0",
    write: "<hr /><blockquote><pre><code></code></pre><p>X1w</p></blockquote>",
    caret: "element:code@0",
    typed: "<hr /><blockquote><pre><code>k</code></pre><p>X1w</p></blockquote>",
    by: "U16",
    base: "<blockquote></blockquote><hr /><blockquote><pre><code></code></pre><p>X1w</p></blockquote>",
    baseCaret: "element:code@0",
  },
  {
    stored: "<blockquote><p>Q0w</p><p></p></blockquote><p>Nw</p>",
    place: "click Q0w end, ArrowRight, Code, click Q0w end",
    presses: 0,
    placed: "text:Q0w@3",
    write:
      "<blockquote><p>Q0w</p><pre><code></code></pre></blockquote><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed:
      "<blockquote><p>Q0w</p><pre><code></code></pre></blockquote><hr /><p>kNw</p>",
    by: "U16",
    base: "<blockquote></blockquote><hr /><blockquote><p>Q0w</p><pre><code></code></pre></blockquote><p>Nw</p>",
    baseCaret: "text:Q0w@0",
  },
  {
    stored: "<blockquote><p>Q0w</p><p></p></blockquote><p>Nw</p>",
    place: "click Q0w end, ArrowRight, Code, click Q0w end",
    presses: 1,
    placed: "text:Nw@0",
    write:
      "<blockquote><p>Q0w</p><pre><code></code></pre></blockquote><hr /><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed:
      "<blockquote><p>Q0w</p><pre><code></code></pre></blockquote><hr /><hr /><p>kNw</p>",
    by: "U16",
    base: "<blockquote></blockquote><hr /><blockquote></blockquote><hr /><blockquote><p>Q0w</p><pre><code></code></pre></blockquote><p>Nw</p>",
    baseCaret: "text:Q0w@0",
  },
  {
    stored: "<blockquote><p>Q0w</p><p></p></blockquote><p>Nw</p>",
    place: "click Q0w end, ArrowRight, Code, Q0w@3 to Nw@1 by code",
    presses: 0,
    placed: "text:Q0w@3|text:Nw@1",
    write:
      "<blockquote><p>Q0w</p><pre><code></code></pre></blockquote><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed:
      "<blockquote><p>Q0w</p><pre><code></code></pre></blockquote><hr /><p>kNw</p>",
    by: "U16",
    base: "<blockquote><p>Q0w</p><pre><code></code></pre></blockquote><p>N</p><hr /><p>w</p>",
    baseCaret: "text:w@0",
  },
  {
    stored: "<blockquote><p>Q0w</p><p></p></blockquote><p>Nw</p>",
    place: "click Q0w end, ArrowRight, Code, Nw@1 to Q0w@3 by code",
    presses: 0,
    placed: "text:Nw@1|text:Q0w@3",
    write:
      "<blockquote><p>Q0w</p><pre><code></code></pre></blockquote><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed:
      "<blockquote><p>Q0w</p><pre><code></code></pre></blockquote><hr /><p>kNw</p>",
    by: "U16",
    base: "<blockquote></blockquote><hr /><blockquote><p>Q0w</p><pre><code></code></pre></blockquote><p>Nw</p>",
    baseCaret: "text:Q0w@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    place: "click X1w@0, Enter, ArrowUp, Code",
    presses: 0,
    placed: "element:code@0",
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><pre><code></code></pre><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:code@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><pre><code>k</code></pre><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
    base: "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><pre><code></code></pre><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    baseCaret: "element:code@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    place: "click X1w@0, Enter, ArrowUp, Code",
    presses: 1,
    placed: "element:code@0",
    write:
      "<ul><li>Pw</li></ul><hr /><hr /><ul><li><blockquote><pre><code></code></pre><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:code@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><hr /><ul><li><blockquote><pre><code>k</code></pre><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
    base: "<ul><li>Pw</li></ul><hr /><hr /><ul><li><blockquote><pre><code></code></pre><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    baseCaret: "element:code@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    place: "click X1w@0, Enter, ArrowUp, Code",
    presses: 2,
    placed: "element:code@0",
    write:
      "<ul><li>Pw</li></ul><hr /><hr /><hr /><ul><li><blockquote><pre><code></code></pre><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:code@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><hr /><hr /><ul><li><blockquote><pre><code>k</code></pre><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
    base: "<ul><li>Pw</li></ul><hr /><hr /><hr /><ul><li><blockquote><pre><code></code></pre><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    baseCaret: "element:code@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    place: "click X1w@0, Enter, ArrowUp, Code, code to X2w@1 by code",
    presses: 0,
    placed: "element:code@0|text:X2w@1",
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><pre><code></code></pre><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:code@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><pre><code>k</code></pre><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    by: "U16",
    base: "<ul><li>Pw</li><li><blockquote><pre><code></code></pre><p>X1w</p><p>X</p></blockquote></li></ul><hr /><ul><li><blockquote><p>2w</p></blockquote></li><li>Nw</li></ul>",
    baseCaret: "text:2w@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    place: "click X1w@0, Enter, ArrowUp, Code, X2w@1 to code by code",
    presses: 0,
    placed: "text:X2w@1|element:code@0",
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><pre><code></code></pre><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:code@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><pre><code>k</code></pre><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    by: "U16",
    base: "<ul><li>Pw</li><li></li></ul><hr /><ul><li><blockquote><pre><code></code></pre><p>X1w</p><p>X2w</p></blockquote></li><li>Nw</li></ul>",
    baseCaret: "element:code@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p></p></blockquote></li><li>Nw</li></ul>",
    place: "paragraph 0 by code, Code, T0w@3 by code",
    presses: 0,
    placed: "text:T0w@3",
    write:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>kNw</li></ul>",
    by: "U17",
    base: "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li></li><li>Nw</li></ul>",
    baseCaret: "element:code@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "click X1w end, Shift+Home, Backspace",
    presses: 0,
    placed: "element:paragraph@0",
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>k</p></blockquote>T2w</li><li>Nw</li></ul>",
    by: "control",
    base: "<ul><li>Pw</li></ul><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "click X1w end, Shift+Home, Backspace",
    presses: 1,
    placed: "element:paragraph@0",
    write:
      "<ul><li>Pw</li></ul><hr /><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><hr /><ul><li><blockquote><p>k</p></blockquote>T2w</li><li>Nw</li></ul>",
    by: "control",
    base: "<ul><li>Pw</li></ul><hr /><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "click X1w end, Shift+Home, Backspace",
    presses: 2,
    placed: "element:paragraph@0",
    write:
      "<ul><li>Pw</li></ul><hr /><hr /><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><hr /><hr /><ul><li><blockquote><p>k</p></blockquote>T2w</li><li>Nw</li></ul>",
    by: "control",
    base: "<ul><li>Pw</li></ul><hr /><hr /><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "click X1w end, Shift+Home, Backspace, click T2w@0",
    presses: 0,
    placed: "text:T2w@0",
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote></blockquote>kT2w</li><li>Nw</li></ul>",
    by: "U17",
    base: "<ul><li>Pw</li><li></li></ul><hr /><ul><li>T2w</li><li>Nw</li></ul>",
    baseCaret: "text:T2w@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "click X1w end, Shift+Home, Backspace, paragraph 0 to T2w@1 by code",
    presses: 0,
    placed: "element:paragraph@0|text:T2w@1",
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>k</p></blockquote>T2w</li><li>Nw</li></ul>",
    by: "U17",
    base: "<ul><li>Pw</li><li><blockquote></blockquote>T</li></ul><hr /><ul><li>2w</li><li>Nw</li></ul>",
    baseCaret: "text:2w@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "click X1w end, Shift+Home, Backspace, T2w@1 to paragraph 0 by code",
    presses: 0,
    placed: "text:T2w@1|element:paragraph@0",
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>k</p></blockquote>T2w</li><li>Nw</li></ul>",
    by: "U17",
    base: "<ul><li>Pw</li><li></li></ul><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p></p></blockquote></li><li>Nw</li></ul>",
    place: "T0w@3 by code",
    presses: 0,
    placed: "text:T0w@3",
    write:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>kNw</li></ul>",
    by: "U17",
    base: "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li></li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p></p></blockquote></li><li>Nw</li></ul>",
    place: "T0w@3 by code",
    presses: 1,
    placed: "text:Nw@0",
    write:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><hr /><ul><li>kNw</li></ul>",
    by: "U17",
    base: "<ul><li>Pw</li><li>T0w</li></ul><hr /><hr /><ul><li></li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p></p></blockquote></li><li>Nw</li></ul>",
    place: "click T0w end",
    presses: 0,
    placed: "text:T0w@3",
    write:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>kNw</li></ul>",
    by: "U17",
    base: "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li></li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p></p></blockquote></li><li>Nw</li></ul>",
    place: "T0w@3 to paragraph 0 by code",
    presses: 0,
    placed: "text:T0w@3|element:paragraph@0",
    write:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>kNw</li></ul>",
    by: "U17",
    base: "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li></li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p></p></blockquote></li><li>Nw</li></ul>",
    place: "paragraph 0 to T0w@3 by code",
    presses: 0,
    placed: "element:paragraph@0|text:T0w@3",
    write:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>kNw</li></ul>",
    by: "U17",
    base: "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li></li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p></p></blockquote></li><li>Nw</li></ul>",
    place: "paragraph 0 by code",
    presses: 0,
    placed: "element:paragraph@0",
    write:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>kNw</li></ul>",
    by: "U17",
    base: "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li></li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ol><li>Pw</li><li>T0w<blockquote><p></p></blockquote></li><li>Nw</li></ol>",
    place: "T0w@3 by code",
    presses: 0,
    placed: "text:T0w@3",
    write:
      "<ol><li>Pw</li><li>T0w<blockquote></blockquote></li></ol><hr /><ol><li>Nw</li></ol>",
    caret: "text:Nw@0",
    typed:
      "<ol><li>Pw</li><li>T0w<blockquote></blockquote></li></ol><hr /><ol><li>kNw</li></ol>",
    by: "U17",
    base: "<ol><li>Pw</li><li>T0w</li></ol><hr /><ol><li></li><li>Nw</li></ol>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored: "<ul><li>Pw</li><li>T0w<blockquote><p></p></blockquote></li></ul>",
    place: "T0w@3 by code",
    presses: 0,
    placed: "text:T0w@3",
    write:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><p></p>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><p>k</p>",
    by: "U17",
    base: "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li></li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p></p><p></p></blockquote></li><li>Nw</li></ul>",
    place: "paragraph 0 by code",
    presses: 0,
    placed: "element:paragraph@0",
    write:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>kNw</li></ul>",
    by: "U17",
    base: "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li></li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p></p><p></p></blockquote></li><li>Nw</li></ul>",
    place: "paragraph 0 by code",
    presses: 1,
    placed: "text:Nw@0",
    write:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><hr /><ul><li>kNw</li></ul>",
    by: "U17",
    base: "<ul><li>Pw</li><li>T0w</li></ul><hr /><hr /><ul><li></li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p></p><p></p></blockquote></li><li>Nw</li></ul>",
    place: "paragraph 1 by code",
    presses: 0,
    placed: "element:paragraph@0",
    write:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>kNw</li></ul>",
    by: "U17",
    base: "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li></li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p></p><p></p></blockquote></li><li>Nw</li></ul>",
    place: "click the quote's first paragraph",
    presses: 0,
    placed: "element:paragraph@0",
    write:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>kNw</li></ul>",
    by: "U17",
    base: "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li></li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p></p><p></p></blockquote></li><li>Nw</li></ul>",
    place: "T0w@3 by code",
    presses: 0,
    placed: "text:T0w@3",
    write:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>kNw</li></ul>",
    by: "U17",
    base: "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li></li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p></p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "paragraph 0 by code",
    presses: 0,
    placed: "element:paragraph@0",
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>k</p></blockquote>T2w</li><li>Nw</li></ul>",
    by: "control",
    base: "<ul><li>Pw</li></ul><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p></p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "paragraph 0 by code",
    presses: 1,
    placed: "element:paragraph@0",
    write:
      "<ul><li>Pw</li></ul><hr /><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><hr /><ul><li><blockquote><p>k</p></blockquote>T2w</li><li>Nw</li></ul>",
    by: "control",
    base: "<ul><li>Pw</li></ul><hr /><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p></p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "T2w@0 by code",
    presses: 0,
    placed: "text:T2w@0",
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote></blockquote>kT2w</li><li>Nw</li></ul>",
    by: "U17",
    base: "<ul><li>Pw</li><li></li></ul><hr /><ul><li>T2w</li><li>Nw</li></ul>",
    baseCaret: "text:T2w@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p></p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "click T2w@0",
    presses: 0,
    placed: "text:T2w@0",
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote></blockquote>kT2w</li><li>Nw</li></ul>",
    by: "U17",
    base: "<ul><li>Pw</li><li></li></ul><hr /><ul><li>T2w</li><li>Nw</li></ul>",
    baseCaret: "text:T2w@0",
  },
  {
    stored: "<ul><li><blockquote><p></p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "paragraph 0 by code",
    presses: 0,
    placed: "element:paragraph@0",
    write: "<hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<hr /><ul><li><blockquote><p>k</p></blockquote>T2w</li><li>Nw</li></ul>",
    by: "control",
    base: "<hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p></p><p></p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "paragraph 0 by code",
    presses: 0,
    placed: "element:paragraph@0",
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>k</p><p></p></blockquote>T2w</li><li>Nw</li></ul>",
    by: "control",
    base: "<ul><li>Pw</li></ul><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p></p><p></p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "paragraph 1 by code",
    presses: 0,
    placed: "element:paragraph@0",
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p></p><p>k</p></blockquote>T2w</li><li>Nw</li></ul>",
    by: "U17",
    base: "<ul><li>Pw</li><li></li></ul><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li><blockquote><p></p></blockquote></li><li>Nw</li></ul>",
    place: "paragraph 0 by code",
    presses: 0,
    placed: "element:paragraph@0",
    write: "<ul><li>Pw</li><li></li></ul><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed: "<ul><li>Pw</li><li></li></ul><hr /><ul><li>kNw</li></ul>",
    by: "U5",
    base: "<ul><li>Pw</li></ul><hr /><ul><li></li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
  {
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p></p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "paragraph 0 by code",
    presses: 0,
    placed: "element:paragraph@0",
    write:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>T2w</li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed:
      "<ul><li>Pw</li><li>T0w<blockquote></blockquote></li></ul><hr /><ul><li>kT2w</li><li>Nw</li></ul>",
    by: "U5",
    base: "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li><blockquote></blockquote>T2w</li><li>Nw</li></ul>",
    baseCaret: "element:paragraph@0",
  },
];
