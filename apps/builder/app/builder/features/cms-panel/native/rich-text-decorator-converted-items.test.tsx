// R2, Task 17 (N1 of the second independent check): T9 for Block type in a
// plain list item. After Heading 2, Quote or Code at an element caret on a
// list item the command replaces (beside an inline image, a line break, or
// in an empty item), the caret is in the converted block at the place
// matching where it was, and a letter typed next lands there, where a
// letter typed in the item would. The same where the command starts from
// an image or a rule selected in such an item (T3: its twin caret, then
// T9). Measured at the head with the fix and at `<base>`; a cell `<base>`
// already meets is titled a control. Every cell goes through `expectEdit`:
// the write, one onChange, the caret, undo, redo, the letter after, no
// console error, each step under 2,000 ms and the fixed point.
import { describe, expect, test } from "vitest";
import {
  at,
  blockType,
  caretKey,
  clickItemCorner,
  expectEdit,
  IMG,
  itemPoint,
  keys,
  LI,
  nodeAfter,
  nodeSelect,
  type Step,
  then,
} from "./rich-text-line-test-kit";

const PLACES: Record<string, Step> = {
  "rule selected by code": nodeSelect("horizontalrule"),
  "rule selected by ArrowRight from T0w": nodeAfter("T0w"),
  "image selected by code": nodeSelect("cms-image"),
  "image selected by ArrowRight from X0w": nodeAfter("X0w"),
  "click T0w end, ArrowRight": then(at("T0w"), keys("{ArrowRight}")),
  "click X0w@1": at("X0w", 1),
  "click X0w end, ArrowRight twice": then(
    at("X0w"),
    keys("{ArrowRight}{ArrowRight}")
  ),
  "click T2w@0, ArrowLeft": then(at("T2w", 0), keys("{ArrowLeft}")),
  "listitem@0 by code": itemPoint(1, 0),
  "listitem@1 by code": itemPoint(1, 1),
  "listitem@2 by code": itemPoint(1, 2),
  "listitem@2 by code (the list's only item)": itemPoint(0, 2),
  "click in the empty item": clickItemCorner(1),
};

type Cell = {
  stored: string;
  place: string;
  /** The selection the place leaves, before the command. */
  placed: string;
  command: "Heading 2" | "Quote" | "Code";
  write: string;
  caret: string;
  typed: string;
  /** "control" where `<base>` gives this cell; otherwise the requirement. */
  by: "control" | "T9" | "T3, T9";
};

const CELLS: Cell[] = [
  {
    stored: LI("T0w<hr>T2w"),
    place: "rule selected by code",
    placed: "node:horizontalrule",
    command: "Heading 2",
    write: "<ul><li>Pw</li><li>T0w<hr /><h2>T2w</h2></li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed: "<ul><li>Pw</li><li>T0w<hr /><h2>kT2w</h2></li><li>Nw</li></ul>",
    by: "T3, T9",
  },
  {
    stored: LI("T0w<hr>T2w"),
    place: "rule selected by code",
    placed: "node:horizontalrule",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li>T0w<hr /><blockquote>T2w</blockquote></li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed:
      "<ul><li>Pw</li><li>T0w<hr /><blockquote>kT2w</blockquote></li><li>Nw</li></ul>",
    by: "T3, T9",
  },
  {
    stored: LI("T0w<hr>T2w"),
    place: "rule selected by code",
    placed: "node:horizontalrule",
    command: "Code",
    write:
      "<ul><li>Pw</li><li>T0w<hr /><pre><code>T2w</code></pre></li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed:
      "<ul><li>Pw</li><li>T0w<hr /><pre><code>kT2w</code></pre></li><li>Nw</li></ul>",
    by: "T3, T9",
  },
  {
    stored: LI("T0w<hr>T2w"),
    place: "rule selected by ArrowRight from T0w",
    placed: "node:horizontalrule",
    command: "Heading 2",
    write: "<ul><li>Pw</li><li>T0w<hr /><h2>T2w</h2></li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed: "<ul><li>Pw</li><li>T0w<hr /><h2>kT2w</h2></li><li>Nw</li></ul>",
    by: "T3, T9",
  },
  {
    stored: LI("T0w<hr>T2w"),
    place: "rule selected by ArrowRight from T0w",
    placed: "node:horizontalrule",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li>T0w<hr /><blockquote>T2w</blockquote></li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed:
      "<ul><li>Pw</li><li>T0w<hr /><blockquote>kT2w</blockquote></li><li>Nw</li></ul>",
    by: "T3, T9",
  },
  {
    stored: LI("T0w<hr>T2w"),
    place: "rule selected by ArrowRight from T0w",
    placed: "node:horizontalrule",
    command: "Code",
    write:
      "<ul><li>Pw</li><li>T0w<hr /><pre><code>T2w</code></pre></li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed:
      "<ul><li>Pw</li><li>T0w<hr /><pre><code>kT2w</code></pre></li><li>Nw</li></ul>",
    by: "T3, T9",
  },
  {
    stored: LI(`X0w${IMG}<hr>T2w`),
    place: "rule selected by code",
    placed: "node:horizontalrule",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li>X0w<img /><hr /><h2>T2w</h2></li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed:
      "<ul><li>Pw</li><li>X0w<img /><hr /><h2>kT2w</h2></li><li>Nw</li></ul>",
    by: "T3, T9",
  },
  {
    stored: LI(`X0w${IMG}<hr>T2w`),
    place: "rule selected by code",
    placed: "node:horizontalrule",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li>X0w<img /><hr /><blockquote>T2w</blockquote></li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed:
      "<ul><li>Pw</li><li>X0w<img /><hr /><blockquote>kT2w</blockquote></li><li>Nw</li></ul>",
    by: "T3, T9",
  },
  {
    stored: LI(`X0w${IMG}<hr>T2w`),
    place: "rule selected by code",
    placed: "node:horizontalrule",
    command: "Code",
    write:
      "<ul><li>Pw</li><li>X0w<img /><hr /><pre><code>T2w</code></pre></li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed:
      "<ul><li>Pw</li><li>X0w<img /><hr /><pre><code>kT2w</code></pre></li><li>Nw</li></ul>",
    by: "T3, T9",
  },
  {
    stored: LI(`X0w${IMG}<hr>T2w`),
    place: "image selected by code",
    placed: "node:cms-image",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><h2>X0w<img /></h2><hr />T2w</li><li>Nw</li></ul>",
    caret: "element:heading@2",
    typed:
      "<ul><li>Pw</li><li><h2>X0w<img />k</h2><hr />T2w</li><li>Nw</li></ul>",
    by: "T3, T9",
  },
  {
    stored: LI(`X0w${IMG}<hr>T2w`),
    place: "image selected by code",
    placed: "node:cms-image",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><blockquote>X0w<img /></blockquote><hr />T2w</li><li>Nw</li></ul>",
    caret: "element:quote@2",
    typed:
      "<ul><li>Pw</li><li><blockquote>X0w<img />k</blockquote><hr />T2w</li><li>Nw</li></ul>",
    by: "T3, T9",
  },
  {
    stored: LI(`X0w${IMG}<hr>T2w`),
    place: "image selected by code",
    placed: "node:cms-image",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><pre><code>X0w</code></pre><img /><hr />T2w</li><li>Nw</li></ul>",
    caret: "text:X0w@3",
    typed:
      "<ul><li>Pw</li><li><pre><code>X0wk</code></pre><img /><hr />T2w</li><li>Nw</li></ul>",
    by: "T3, T9",
  },
  {
    stored: LI("T0w<br>"),
    place: "click T0w end, ArrowRight",
    placed: "element:listitem@2",
    command: "Heading 2",
    write: "<ul><li>Pw</li></ul><h2>T0w<br /></h2><ul><li>Nw</li></ul>",
    caret: "element:heading@2",
    typed: "<ul><li>Pw</li></ul><h2>T0w<br />k</h2><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI("T0w<br>"),
    place: "click T0w end, ArrowRight",
    placed: "element:listitem@2",
    command: "Quote",
    write:
      "<ul><li>Pw</li></ul><blockquote>T0w<br /></blockquote><ul><li>Nw</li></ul>",
    caret: "element:quote@2",
    typed:
      "<ul><li>Pw</li></ul><blockquote>T0w<br />k</blockquote><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI("T0w<br>"),
    place: "click T0w end, ArrowRight",
    placed: "element:listitem@2",
    command: "Code",
    write:
      "<ul><li>Pw</li></ul><pre><code>T0w\n</code></pre><ul><li>Nw</li></ul>",
    caret: "element:code@2",
    typed:
      "<ul><li>Pw</li></ul><pre><code>T0w\nk</code></pre><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI(`X0w${IMG}`),
    place: "click X0w@1",
    placed: "text:X0w@1",
    command: "Heading 2",
    write: "<ul><li>Pw</li></ul><h2>X0w<img /></h2><ul><li>Nw</li></ul>",
    caret: "text:X0w@1",
    typed: "<ul><li>Pw</li></ul><h2>Xk0w<img /></h2><ul><li>Nw</li></ul>",
    by: "control",
  },
  {
    stored: LI(`X0w${IMG}`),
    place: "click X0w@1",
    placed: "text:X0w@1",
    command: "Quote",
    write:
      "<ul><li>Pw</li></ul><blockquote>X0w<img /></blockquote><ul><li>Nw</li></ul>",
    caret: "text:X0w@1",
    typed:
      "<ul><li>Pw</li></ul><blockquote>Xk0w<img /></blockquote><ul><li>Nw</li></ul>",
    by: "control",
  },
  {
    stored: LI(`X0w${IMG}`),
    place: "click X0w@1",
    placed: "text:X0w@1",
    command: "Code",
    write:
      "<ul><li>Pw</li></ul><pre><code>X0w</code></pre><p><img /></p><ul><li>Nw</li></ul>",
    caret: "text:X0w@1",
    typed:
      "<ul><li>Pw</li></ul><pre><code>Xk0w</code></pre><p><img /></p><ul><li>Nw</li></ul>",
    by: "control",
  },
  {
    stored: LI(`X0w${IMG}`),
    place: "listitem@2 by code",
    placed: "element:listitem@2",
    command: "Heading 2",
    write: "<ul><li>Pw</li></ul><h2>X0w<img /></h2><ul><li>Nw</li></ul>",
    caret: "element:heading@2",
    typed: "<ul><li>Pw</li></ul><h2>X0w<img />k</h2><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI(`X0w${IMG}`),
    place: "listitem@2 by code",
    placed: "element:listitem@2",
    command: "Quote",
    write:
      "<ul><li>Pw</li></ul><blockquote>X0w<img /></blockquote><ul><li>Nw</li></ul>",
    caret: "element:quote@2",
    typed:
      "<ul><li>Pw</li></ul><blockquote>X0w<img />k</blockquote><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI(`X0w${IMG}`),
    place: "listitem@2 by code",
    placed: "element:listitem@2",
    command: "Code",
    write:
      "<ul><li>Pw</li></ul><pre><code>X0w</code></pre><p><img /></p><ul><li>Nw</li></ul>",
    caret: "text:X0w@3",
    typed:
      "<ul><li>Pw</li></ul><pre><code>X0wk</code></pre><p><img /></p><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI(`X0w${IMG}`),
    place: "click X0w end, ArrowRight twice",
    placed: "element:listitem@2",
    command: "Heading 2",
    write: "<ul><li>Pw</li></ul><h2>X0w<img /></h2><ul><li>Nw</li></ul>",
    caret: "element:heading@2",
    typed: "<ul><li>Pw</li></ul><h2>X0w<img />k</h2><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI(`X0w${IMG}`),
    place: "click X0w end, ArrowRight twice",
    placed: "element:listitem@2",
    command: "Quote",
    write:
      "<ul><li>Pw</li></ul><blockquote>X0w<img /></blockquote><ul><li>Nw</li></ul>",
    caret: "element:quote@2",
    typed:
      "<ul><li>Pw</li></ul><blockquote>X0w<img />k</blockquote><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI(`X0w${IMG}`),
    place: "click X0w end, ArrowRight twice",
    placed: "element:listitem@2",
    command: "Code",
    write:
      "<ul><li>Pw</li></ul><pre><code>X0w</code></pre><p><img /></p><ul><li>Nw</li></ul>",
    caret: "text:X0w@3",
    typed:
      "<ul><li>Pw</li></ul><pre><code>X0wk</code></pre><p><img /></p><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI(`X0w${IMG}`),
    place: "image selected by ArrowRight from X0w",
    placed: "node:cms-image",
    command: "Heading 2",
    write: "<ul><li>Pw</li></ul><h2>X0w<img /></h2><ul><li>Nw</li></ul>",
    caret: "element:heading@2",
    typed: "<ul><li>Pw</li></ul><h2>X0w<img />k</h2><ul><li>Nw</li></ul>",
    by: "T3, T9",
  },
  {
    stored: LI(`X0w${IMG}`),
    place: "image selected by ArrowRight from X0w",
    placed: "node:cms-image",
    command: "Quote",
    write:
      "<ul><li>Pw</li></ul><blockquote>X0w<img /></blockquote><ul><li>Nw</li></ul>",
    caret: "element:quote@2",
    typed:
      "<ul><li>Pw</li></ul><blockquote>X0w<img />k</blockquote><ul><li>Nw</li></ul>",
    by: "T3, T9",
  },
  {
    stored: LI(`X0w${IMG}`),
    place: "image selected by ArrowRight from X0w",
    placed: "node:cms-image",
    command: "Code",
    write:
      "<ul><li>Pw</li></ul><pre><code>X0w</code></pre><p><img /></p><ul><li>Nw</li></ul>",
    caret: "text:X0w@3",
    typed:
      "<ul><li>Pw</li></ul><pre><code>X0wk</code></pre><p><img /></p><ul><li>Nw</li></ul>",
    by: "T3, T9",
  },
  {
    stored: LI(`X0w${IMG}`),
    place: "image selected by code",
    placed: "node:cms-image",
    command: "Heading 2",
    write: "<ul><li>Pw</li></ul><h2>X0w<img /></h2><ul><li>Nw</li></ul>",
    caret: "element:heading@2",
    typed: "<ul><li>Pw</li></ul><h2>X0w<img />k</h2><ul><li>Nw</li></ul>",
    by: "T3, T9",
  },
  {
    stored: LI(`X0w${IMG}`),
    place: "image selected by code",
    placed: "node:cms-image",
    command: "Quote",
    write:
      "<ul><li>Pw</li></ul><blockquote>X0w<img /></blockquote><ul><li>Nw</li></ul>",
    caret: "element:quote@2",
    typed:
      "<ul><li>Pw</li></ul><blockquote>X0w<img />k</blockquote><ul><li>Nw</li></ul>",
    by: "T3, T9",
  },
  {
    stored: LI(`X0w${IMG}`),
    place: "image selected by code",
    placed: "node:cms-image",
    command: "Code",
    write:
      "<ul><li>Pw</li></ul><pre><code>X0w</code></pre><p><img /></p><ul><li>Nw</li></ul>",
    caret: "text:X0w@3",
    typed:
      "<ul><li>Pw</li></ul><pre><code>X0wk</code></pre><p><img /></p><ul><li>Nw</li></ul>",
    by: "T3, T9",
  },
  {
    stored: LI("T0w<br>T2w"),
    place: "listitem@1 by code",
    placed: "element:listitem@1",
    command: "Heading 2",
    write: "<ul><li>Pw</li></ul><h2>T0w<br />T2w</h2><ul><li>Nw</li></ul>",
    caret: "element:heading@1",
    typed: "<ul><li>Pw</li></ul><h2>T0wk<br />T2w</h2><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI("T0w<br>T2w"),
    place: "listitem@1 by code",
    placed: "element:listitem@1",
    command: "Quote",
    write:
      "<ul><li>Pw</li></ul><blockquote>T0w<br />T2w</blockquote><ul><li>Nw</li></ul>",
    caret: "element:quote@1",
    typed:
      "<ul><li>Pw</li></ul><blockquote>T0wk<br />T2w</blockquote><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI("T0w<br>T2w"),
    place: "listitem@1 by code",
    placed: "element:listitem@1",
    command: "Code",
    write:
      "<ul><li>Pw</li></ul><pre><code>T0w\nT2w</code></pre><ul><li>Nw</li></ul>",
    caret: "element:code@1",
    typed:
      "<ul><li>Pw</li></ul><pre><code>T0wk\nT2w</code></pre><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI("T0w<br>T2w"),
    place: "click T2w@0, ArrowLeft",
    placed: "element:listitem@1",
    command: "Heading 2",
    write: "<ul><li>Pw</li></ul><h2>T0w<br />T2w</h2><ul><li>Nw</li></ul>",
    caret: "element:heading@1",
    typed: "<ul><li>Pw</li></ul><h2>T0wk<br />T2w</h2><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI("T0w<br>T2w"),
    place: "click T2w@0, ArrowLeft",
    placed: "element:listitem@1",
    command: "Quote",
    write:
      "<ul><li>Pw</li></ul><blockquote>T0w<br />T2w</blockquote><ul><li>Nw</li></ul>",
    caret: "element:quote@1",
    typed:
      "<ul><li>Pw</li></ul><blockquote>T0wk<br />T2w</blockquote><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI("T0w<br>T2w"),
    place: "click T2w@0, ArrowLeft",
    placed: "element:listitem@1",
    command: "Code",
    write:
      "<ul><li>Pw</li></ul><pre><code>T0w\nT2w</code></pre><ul><li>Nw</li></ul>",
    caret: "element:code@1",
    typed:
      "<ul><li>Pw</li></ul><pre><code>T0wk\nT2w</code></pre><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI("T0w<br>"),
    place: "listitem@2 by code",
    placed: "element:listitem@2",
    command: "Heading 2",
    write: "<ul><li>Pw</li></ul><h2>T0w<br /></h2><ul><li>Nw</li></ul>",
    caret: "element:heading@2",
    typed: "<ul><li>Pw</li></ul><h2>T0w<br />k</h2><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI("T0w<br>"),
    place: "listitem@2 by code",
    placed: "element:listitem@2",
    command: "Quote",
    write:
      "<ul><li>Pw</li></ul><blockquote>T0w<br /></blockquote><ul><li>Nw</li></ul>",
    caret: "element:quote@2",
    typed:
      "<ul><li>Pw</li></ul><blockquote>T0w<br />k</blockquote><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI("T0w<br>"),
    place: "listitem@2 by code",
    placed: "element:listitem@2",
    command: "Code",
    write:
      "<ul><li>Pw</li></ul><pre><code>T0w\n</code></pre><ul><li>Nw</li></ul>",
    caret: "element:code@2",
    typed:
      "<ul><li>Pw</li></ul><pre><code>T0w\nk</code></pre><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI("T0w<br>"),
    place: "listitem@1 by code",
    placed: "element:listitem@1",
    command: "Heading 2",
    write: "<ul><li>Pw</li></ul><h2>T0w<br /></h2><ul><li>Nw</li></ul>",
    caret: "element:heading@1",
    typed: "<ul><li>Pw</li></ul><h2>T0wk<br /></h2><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI("T0w<br>"),
    place: "listitem@1 by code",
    placed: "element:listitem@1",
    command: "Quote",
    write:
      "<ul><li>Pw</li></ul><blockquote>T0w<br /></blockquote><ul><li>Nw</li></ul>",
    caret: "element:quote@1",
    typed:
      "<ul><li>Pw</li></ul><blockquote>T0wk<br /></blockquote><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI("T0w<br>"),
    place: "listitem@1 by code",
    placed: "element:listitem@1",
    command: "Code",
    write:
      "<ul><li>Pw</li></ul><pre><code>T0w\n</code></pre><ul><li>Nw</li></ul>",
    caret: "element:code@1",
    typed:
      "<ul><li>Pw</li></ul><pre><code>T0wk\n</code></pre><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI(`${IMG}T1w`),
    place: "listitem@0 by code",
    placed: "element:listitem@0",
    command: "Heading 2",
    write: "<ul><li>Pw</li></ul><h2><img />T1w</h2><ul><li>Nw</li></ul>",
    caret: "element:heading@0",
    typed: "<ul><li>Pw</li></ul><h2>k<img />T1w</h2><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI(`${IMG}T1w`),
    place: "listitem@0 by code",
    placed: "element:listitem@0",
    command: "Quote",
    write:
      "<ul><li>Pw</li></ul><blockquote><img />T1w</blockquote><ul><li>Nw</li></ul>",
    caret: "element:quote@0",
    typed:
      "<ul><li>Pw</li></ul><blockquote>k<img />T1w</blockquote><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI(`${IMG}T1w`),
    place: "listitem@0 by code",
    placed: "element:listitem@0",
    command: "Code",
    write:
      "<ul><li>Pw</li></ul><pre><code>T1w</code></pre><p><img /></p><ul><li>Nw</li></ul>",
    caret: "text:T1w@0",
    typed:
      "<ul><li>Pw</li></ul><pre><code>kT1w</code></pre><p><img /></p><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI(""),
    place: "listitem@0 by code",
    placed: "element:listitem@0",
    command: "Heading 2",
    write: "<ul><li>Pw</li></ul><h2></h2><ul><li>Nw</li></ul>",
    caret: "element:heading@0",
    typed: "<ul><li>Pw</li></ul><h2>k</h2><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI(""),
    place: "listitem@0 by code",
    placed: "element:listitem@0",
    command: "Quote",
    write: "<ul><li>Pw</li></ul><blockquote></blockquote><ul><li>Nw</li></ul>",
    caret: "element:quote@0",
    typed: "<ul><li>Pw</li></ul><blockquote>k</blockquote><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI(""),
    place: "listitem@0 by code",
    placed: "element:listitem@0",
    command: "Code",
    write: "<ul><li>Pw</li></ul><pre><code></code></pre><ul><li>Nw</li></ul>",
    caret: "element:code@0",
    typed: "<ul><li>Pw</li></ul><pre><code>k</code></pre><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI(""),
    place: "click in the empty item",
    placed: "element:listitem@0",
    command: "Heading 2",
    write: "<ul><li>Pw</li></ul><h2></h2><ul><li>Nw</li></ul>",
    caret: "element:heading@0",
    typed: "<ul><li>Pw</li></ul><h2>k</h2><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI(""),
    place: "click in the empty item",
    placed: "element:listitem@0",
    command: "Quote",
    write: "<ul><li>Pw</li></ul><blockquote></blockquote><ul><li>Nw</li></ul>",
    caret: "element:quote@0",
    typed: "<ul><li>Pw</li></ul><blockquote>k</blockquote><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: LI(""),
    place: "click in the empty item",
    placed: "element:listitem@0",
    command: "Code",
    write: "<ul><li>Pw</li></ul><pre><code></code></pre><ul><li>Nw</li></ul>",
    caret: "element:code@0",
    typed: "<ul><li>Pw</li></ul><pre><code>k</code></pre><ul><li>Nw</li></ul>",
    by: "T9",
  },
  {
    stored: `<ul><li>X0w${IMG}</li></ul>`,
    place: "listitem@2 by code (the list's only item)",
    placed: "element:listitem@2",
    command: "Heading 2",
    write: "<h2>X0w<img /></h2>",
    caret: "element:heading@2",
    typed: "<h2>X0w<img />k</h2>",
    by: "control",
  },
  {
    stored: `<ul><li>X0w${IMG}</li></ul>`,
    place: "listitem@2 by code (the list's only item)",
    placed: "element:listitem@2",
    command: "Quote",
    write: "<blockquote>X0w<img /></blockquote>",
    caret: "element:quote@2",
    typed: "<blockquote>X0w<img />k</blockquote>",
    by: "control",
  },
  {
    stored: `<ul><li>X0w${IMG}</li></ul>`,
    place: "listitem@2 by code (the list's only item)",
    placed: "element:listitem@2",
    command: "Code",
    write: "<pre><code>X0w</code></pre><p><img /></p>",
    caret: "text:X0w@3",
    typed: "<pre><code>X0wk</code></pre><p><img /></p>",
    by: "control",
  },
  {
    stored: `<ol><li>Pw</li><li>X0w${IMG}</li><li>Nw</li></ol>`,
    place: "listitem@2 by code",
    placed: "element:listitem@2",
    command: "Heading 2",
    write: "<ol><li>Pw</li></ol><h2>X0w<img /></h2><ol><li>Nw</li></ol>",
    caret: "element:heading@2",
    typed: "<ol><li>Pw</li></ol><h2>X0w<img />k</h2><ol><li>Nw</li></ol>",
    by: "T9",
  },
  {
    stored: `<ol><li>Pw</li><li>X0w${IMG}</li><li>Nw</li></ol>`,
    place: "listitem@2 by code",
    placed: "element:listitem@2",
    command: "Quote",
    write:
      "<ol><li>Pw</li></ol><blockquote>X0w<img /></blockquote><ol><li>Nw</li></ol>",
    caret: "element:quote@2",
    typed:
      "<ol><li>Pw</li></ol><blockquote>X0w<img />k</blockquote><ol><li>Nw</li></ol>",
    by: "T9",
  },
  {
    stored: `<ol><li>Pw</li><li>X0w${IMG}</li><li>Nw</li></ol>`,
    place: "listitem@2 by code",
    placed: "element:listitem@2",
    command: "Code",
    write:
      "<ol><li>Pw</li></ol><pre><code>X0w</code></pre><p><img /></p><ol><li>Nw</li></ol>",
    caret: "text:X0w@3",
    typed:
      "<ol><li>Pw</li></ol><pre><code>X0wk</code></pre><p><img /></p><ol><li>Nw</li></ol>",
    by: "T9",
  },
  {
    stored: `<p>Pw</p><p>X0w${IMG}</p><p>Nw</p>`,
    place: "click X0w end, ArrowRight twice",
    placed: "element:paragraph@2",
    command: "Heading 2",
    write: "<p>Pw</p><h2>X0w<img /></h2><p>Nw</p>",
    caret: "element:heading@2",
    typed: "<p>Pw</p><h2>X0w<img />k</h2><p>Nw</p>",
    by: "control",
  },
  {
    stored: `<p>Pw</p><p>X0w${IMG}</p><p>Nw</p>`,
    place: "click X0w end, ArrowRight twice",
    placed: "element:paragraph@2",
    command: "Quote",
    write: "<p>Pw</p><blockquote>X0w<img /></blockquote><p>Nw</p>",
    caret: "element:quote@2",
    typed: "<p>Pw</p><blockquote>X0w<img />k</blockquote><p>Nw</p>",
    by: "control",
  },
  {
    stored: `<p>Pw</p><p>X0w${IMG}</p><p>Nw</p>`,
    place: "click X0w end, ArrowRight twice",
    placed: "element:paragraph@2",
    command: "Code",
    write: "<p>Pw</p><pre><code>X0w</code></pre><p><img /></p><p>Nw</p>",
    caret: "text:X0w@3",
    typed: "<p>Pw</p><pre><code>X0wk</code></pre><p><img /></p><p>Nw</p>",
    by: "control",
  },
];

describe("T9: Block type at an element caret in a plain list item", () => {
  for (const cell of CELLS) {
    const title = `${cell.by === "control" ? "control" : cell.by}: ${cell.command} in ${cell.stored}, ${cell.place}`;
    test(title, async () => {
      const place = PLACES[cell.place];
      expect(place, cell.place).toBeDefined();
      await expectEdit({
        stored: cell.stored,
        place: then(place, async () => {
          expect(caretKey(), "the selection the place left").toBe(cell.placed);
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
