// R2, Task 19 (U15, F1 of the fourth independent check): Block type over a
// range that also holds a rule or a figure keeps an end that stands in an
// empty list item, in the block made for that item; a rule or a figure in
// the range stays as it is. The three rows of the check's F1 table (a rule
// at the root after the list, a lined item with a rule, a figure at the
// root after the list) and the other places it names (a rule at the root
// before the list, a quote with a rule), forward and backward, by keys and
// by code, Heading 2, Quote and Code. Ranges on the same shapes that stop
// before the rule or figure are measured too (controls where `<base>`
// already keeps the end). Quote over a range whose anchor is in a quote
// writes nothing (a quote is not made in a quote), as at `<base>`. `base` is `<base>`'s write
// and selection for the record; `by` is "control" where `<base>` gives the
// cell's write, selection and letter.
import { rangeBetween } from "./rich-text-decorator-cells-divider-range";
import { FIG } from "./rich-text-decorator-cells-paste";
import {
  at,
  clickItemCorner,
  keys,
  type Step,
  then,
} from "./rich-text-line-test-kit";

/** The shapes, by the place the rule or figure stands. */
export const DECORATED_RANGE_SHAPES = {
  "a rule after the list": "<ul><li>Pw</li><li></li></ul><hr><p>Nw</p>",
  "a lined item with a rule":
    "<ul><li>Pw</li><li></li><li>T0w<hr>T2w</li></ul>",
  "a figure after the list": `<ul><li>Pw</li><li></li></ul>${FIG}<p>Nw</p>`,
  "a rule before the list": "<p>Pw</p><hr><ul><li></li><li>Nw</li></ul>",
  "a quote with a rule":
    "<ul><li>Pw</li><li></li></ul><blockquote><p>Q0w</p><hr><p>Q2w</p></blockquote>",
};

export const DECORATED_RANGE_PLACES: Record<string, Step> = {
  "click Pw end, ArrowRight, Shift+ArrowDown": then(
    at("Pw"),
    keys("{ArrowRight}{Shift>}{ArrowDown}{/Shift}")
  ),
  "click Pw end, ArrowRight, Shift+ArrowDown twice": then(
    at("Pw"),
    keys("{ArrowRight}{Shift>}{ArrowDown}{ArrowDown}{/Shift}")
  ),
  "click Pw end, ArrowRight, Shift+Ctrl+End": then(
    at("Pw"),
    keys("{ArrowRight}{Shift>}{Control>}{End}{/Control}{/Shift}")
  ),
  "click Nw end, Shift+ArrowUp": then(
    at("Nw"),
    keys("{Shift>}{ArrowUp}{/Shift}")
  ),
  "click T2w end, Shift+ArrowUp twice": then(
    at("T2w"),
    keys("{Shift>}{ArrowUp}{ArrowUp}{/Shift}")
  ),
  "click Q2w end, Shift+ArrowUp twice": then(
    at("Q2w"),
    keys("{Shift>}{ArrowUp}{ArrowUp}{/Shift}")
  ),
  "click Pw@1, Shift+ArrowDown": then(
    at("Pw", 1),
    keys("{Shift>}{ArrowDown}{/Shift}")
  ),
  "click the first item's corner, Shift+ArrowUp": then(
    clickItemCorner(0),
    keys("{Shift>}{ArrowUp}{/Shift}")
  ),
  "the empty item to Nw@2 by code": rangeBetween(
    { item: 1, at: 0 },
    { text: "Nw", offset: 2 }
  ),
  "Nw@2 to the empty item by code": rangeBetween(
    { text: "Nw", offset: 2 },
    { item: 1, at: 0 }
  ),
  "the empty item to T2w@0 by code": rangeBetween(
    { item: 1, at: 0 },
    { text: "T2w", offset: 0 }
  ),
  "T2w@0 to the empty item by code": rangeBetween(
    { text: "T2w", offset: 0 },
    { item: 1, at: 0 }
  ),
  "the empty item to Q2w@1 by code": rangeBetween(
    { item: 1, at: 0 },
    { text: "Q2w", offset: 1 }
  ),
  "Q2w@1 to the empty item by code": rangeBetween(
    { text: "Q2w", offset: 1 },
    { item: 1, at: 0 }
  ),
  "Pw@1 to the empty item by code": rangeBetween(
    { text: "Pw", offset: 1 },
    { item: 1, at: 0 }
  ),
  "the empty item to Pw@1 by code": rangeBetween(
    { item: 1, at: 0 },
    { text: "Pw", offset: 1 }
  ),
  "Pw@1 to the first item by code": rangeBetween(
    { text: "Pw", offset: 1 },
    { item: 0, at: 0 }
  ),
  "the first item to Pw@1 by code": rangeBetween(
    { item: 0, at: 0 },
    { text: "Pw", offset: 1 }
  ),
};

export type DecoratedRangeCell = {
  shape: keyof typeof DECORATED_RANGE_SHAPES;
  place: string;
  command: string;
  /** The selection before the command. */
  placed: string;
  /** Null where the command writes nothing. */
  write: string | null;
  caret: string;
  typed: string;
  by: string;
  /** `<base>`'s write and selection, for the record. */
  base: string | null;
  baseCaret: string;
};

export const DECORATED_RANGE_CELLS: DecoratedRangeCell[] = [
  {
    shape: "a rule after the list",
    place: "click Pw end, ArrowRight, Shift+ArrowDown",
    command: "Heading 2",
    placed: "element:listitem@0|text:Nw@2",
    write: "<ul><li>Pw</li></ul><h2></h2><hr /><h2>Nw</h2>",
    caret: "element:heading@0|text:Nw@2",
    typed: "<ul><li>Pw</li></ul><h2>k</h2>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><h2></h2><hr /><h2>Nw</h2>",
    baseCaret: "text:Pw@2|text:Nw@2",
  },
  {
    shape: "a rule after the list",
    place: "click Pw end, ArrowRight, Shift+ArrowDown",
    command: "Quote",
    placed: "element:listitem@0|text:Nw@2",
    write:
      "<ul><li>Pw</li></ul><blockquote></blockquote><hr /><blockquote>Nw</blockquote>",
    caret: "element:quote@0|text:Nw@2",
    typed: "<ul><li>Pw</li></ul><blockquote>k</blockquote>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><blockquote></blockquote><hr /><blockquote>Nw</blockquote>",
    baseCaret: "text:Pw@2|text:Nw@2",
  },
  {
    shape: "a rule after the list",
    place: "click Pw end, ArrowRight, Shift+ArrowDown",
    command: "Code",
    placed: "element:listitem@0|text:Nw@2",
    write:
      "<ul><li>Pw</li></ul><pre><code></code></pre><hr /><pre><code>Nw</code></pre>",
    caret: "element:code@0|text:Nw@2",
    typed: "<ul><li>Pw</li></ul><pre><code>k</code></pre>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><pre><code></code></pre><hr /><pre><code>Nw</code></pre>",
    baseCaret: "text:Pw@2|text:Nw@2",
  },
  {
    shape: "a rule after the list",
    place: "click Nw end, Shift+ArrowUp",
    command: "Heading 2",
    placed: "text:Nw@2|element:listitem@0",
    write: "<ul><li>Pw</li></ul><h2></h2><hr /><h2>Nw</h2>",
    caret: "text:Nw@2|element:heading@0",
    typed: "<ul><li>Pw</li></ul><h2>k</h2>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><h2></h2><hr /><h2>Nw</h2>",
    baseCaret: "text:Nw@2|text:Pw@2",
  },
  {
    shape: "a rule after the list",
    place: "click Nw end, Shift+ArrowUp",
    command: "Quote",
    placed: "text:Nw@2|element:listitem@0",
    write:
      "<ul><li>Pw</li></ul><blockquote></blockquote><hr /><blockquote>Nw</blockquote>",
    caret: "text:Nw@2|element:quote@0",
    typed: "<ul><li>Pw</li></ul><blockquote>k</blockquote>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><blockquote></blockquote><hr /><blockquote>Nw</blockquote>",
    baseCaret: "text:Nw@2|text:Pw@2",
  },
  {
    shape: "a rule after the list",
    place: "click Nw end, Shift+ArrowUp",
    command: "Code",
    placed: "text:Nw@2|element:listitem@0",
    write:
      "<ul><li>Pw</li></ul><pre><code></code></pre><hr /><pre><code>Nw</code></pre>",
    caret: "text:Nw@2|element:code@0",
    typed: "<ul><li>Pw</li></ul><pre><code>k</code></pre>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><pre><code></code></pre><hr /><pre><code>Nw</code></pre>",
    baseCaret: "text:Nw@2|text:Pw@2",
  },
  {
    shape: "a rule after the list",
    place: "the empty item to Nw@2 by code",
    command: "Heading 2",
    placed: "element:listitem@0|text:Nw@2",
    write: "<ul><li>Pw</li></ul><h2></h2><hr /><h2>Nw</h2>",
    caret: "element:heading@0|text:Nw@2",
    typed: "<ul><li>Pw</li></ul><h2>k</h2>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><h2></h2><hr /><h2>Nw</h2>",
    baseCaret: "text:Pw@2|text:Nw@2",
  },
  {
    shape: "a rule after the list",
    place: "the empty item to Nw@2 by code",
    command: "Quote",
    placed: "element:listitem@0|text:Nw@2",
    write:
      "<ul><li>Pw</li></ul><blockquote></blockquote><hr /><blockquote>Nw</blockquote>",
    caret: "element:quote@0|text:Nw@2",
    typed: "<ul><li>Pw</li></ul><blockquote>k</blockquote>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><blockquote></blockquote><hr /><blockquote>Nw</blockquote>",
    baseCaret: "text:Pw@2|text:Nw@2",
  },
  {
    shape: "a rule after the list",
    place: "the empty item to Nw@2 by code",
    command: "Code",
    placed: "element:listitem@0|text:Nw@2",
    write:
      "<ul><li>Pw</li></ul><pre><code></code></pre><hr /><pre><code>Nw</code></pre>",
    caret: "element:code@0|text:Nw@2",
    typed: "<ul><li>Pw</li></ul><pre><code>k</code></pre>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><pre><code></code></pre><hr /><pre><code>Nw</code></pre>",
    baseCaret: "text:Pw@2|text:Nw@2",
  },
  {
    shape: "a rule after the list",
    place: "Nw@2 to the empty item by code",
    command: "Heading 2",
    placed: "text:Nw@2|element:listitem@0",
    write: "<ul><li>Pw</li></ul><h2></h2><hr /><h2>Nw</h2>",
    caret: "text:Nw@2|element:heading@0",
    typed: "<ul><li>Pw</li></ul><h2>k</h2>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><h2></h2><hr /><h2>Nw</h2>",
    baseCaret: "text:Nw@2|text:Pw@2",
  },
  {
    shape: "a rule after the list",
    place: "Nw@2 to the empty item by code",
    command: "Quote",
    placed: "text:Nw@2|element:listitem@0",
    write:
      "<ul><li>Pw</li></ul><blockquote></blockquote><hr /><blockquote>Nw</blockquote>",
    caret: "text:Nw@2|element:quote@0",
    typed: "<ul><li>Pw</li></ul><blockquote>k</blockquote>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><blockquote></blockquote><hr /><blockquote>Nw</blockquote>",
    baseCaret: "text:Nw@2|text:Pw@2",
  },
  {
    shape: "a rule after the list",
    place: "Nw@2 to the empty item by code",
    command: "Code",
    placed: "text:Nw@2|element:listitem@0",
    write:
      "<ul><li>Pw</li></ul><pre><code></code></pre><hr /><pre><code>Nw</code></pre>",
    caret: "text:Nw@2|element:code@0",
    typed: "<ul><li>Pw</li></ul><pre><code>k</code></pre>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><pre><code></code></pre><hr /><pre><code>Nw</code></pre>",
    baseCaret: "text:Nw@2|text:Pw@2",
  },
  {
    shape: "a rule after the list",
    place: "click Pw@1, Shift+ArrowDown",
    command: "Heading 2",
    placed: "text:Pw@1|element:listitem@0",
    write: "<h2>Pw</h2><h2></h2><hr /><p>Nw</p>",
    caret: "text:Pw@1|element:heading@0",
    typed: "<h2>Pk</h2><hr /><p>Nw</p>",
    by: "control",
    base: "<h2>Pw</h2><h2></h2><hr /><p>Nw</p>",
    baseCaret: "text:Pw@1|element:heading@0",
  },
  {
    shape: "a rule after the list",
    place: "click Pw@1, Shift+ArrowDown",
    command: "Quote",
    placed: "text:Pw@1|element:listitem@0",
    write:
      "<blockquote>Pw</blockquote><blockquote></blockquote><hr /><p>Nw</p>",
    caret: "text:Pw@1|element:quote@0",
    typed: "<blockquote>Pk</blockquote><hr /><p>Nw</p>",
    by: "control",
    base: "<blockquote>Pw</blockquote><blockquote></blockquote><hr /><p>Nw</p>",
    baseCaret: "text:Pw@1|element:quote@0",
  },
  {
    shape: "a rule after the list",
    place: "click Pw@1, Shift+ArrowDown",
    command: "Code",
    placed: "text:Pw@1|element:listitem@0",
    write: "<pre><code>Pw</code></pre><pre><code></code></pre><hr /><p>Nw</p>",
    caret: "text:Pw@1|element:code@0",
    typed: "<pre><code>Pk</code></pre><hr /><p>Nw</p>",
    by: "control",
    base: "<pre><code>Pw</code></pre><pre><code></code></pre><hr /><p>Nw</p>",
    baseCaret: "text:Pw@1|element:code@0",
  },
  {
    shape: "a rule after the list",
    place: "the empty item to Pw@1 by code",
    command: "Heading 2",
    placed: "element:listitem@0|text:Pw@1",
    write: "<h2>Pw</h2><h2></h2><hr /><p>Nw</p>",
    caret: "element:heading@0|text:Pw@1",
    typed: "<h2>Pk</h2><hr /><p>Nw</p>",
    by: "control",
    base: "<h2>Pw</h2><h2></h2><hr /><p>Nw</p>",
    baseCaret: "element:heading@0|text:Pw@1",
  },
  {
    shape: "a rule after the list",
    place: "the empty item to Pw@1 by code",
    command: "Quote",
    placed: "element:listitem@0|text:Pw@1",
    write:
      "<blockquote>Pw</blockquote><blockquote></blockquote><hr /><p>Nw</p>",
    caret: "element:quote@0|text:Pw@1",
    typed: "<blockquote>Pk</blockquote><hr /><p>Nw</p>",
    by: "control",
    base: "<blockquote>Pw</blockquote><blockquote></blockquote><hr /><p>Nw</p>",
    baseCaret: "element:quote@0|text:Pw@1",
  },
  {
    shape: "a rule after the list",
    place: "the empty item to Pw@1 by code",
    command: "Code",
    placed: "element:listitem@0|text:Pw@1",
    write: "<pre><code>Pw</code></pre><pre><code></code></pre><hr /><p>Nw</p>",
    caret: "element:code@0|text:Pw@1",
    typed: "<pre><code>Pk</code></pre><hr /><p>Nw</p>",
    by: "control",
    base: "<pre><code>Pw</code></pre><pre><code></code></pre><hr /><p>Nw</p>",
    baseCaret: "element:code@0|text:Pw@1",
  },
  {
    shape: "a lined item with a rule",
    place: "click Pw end, ArrowRight, Shift+ArrowDown twice",
    command: "Heading 2",
    placed: "element:listitem@0|text:T2w@0",
    write:
      "<ul><li>Pw</li></ul><h2></h2><ul><li><h2>T0w</h2><hr /><h2>T2w</h2></li></ul>",
    caret: "element:heading@0|text:T2w@0",
    typed: "<ul><li>Pw</li></ul><h2>kT2w</h2>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><h2></h2><ul><li><h2>T0w</h2><hr /><h2>T2w</h2></li></ul>",
    baseCaret: "text:Pw@2|text:T2w@0",
  },
  {
    shape: "a lined item with a rule",
    place: "click Pw end, ArrowRight, Shift+ArrowDown twice",
    command: "Quote",
    placed: "element:listitem@0|text:T2w@0",
    write:
      "<ul><li>Pw</li></ul><blockquote></blockquote><ul><li><blockquote>T0w</blockquote><hr /><blockquote>T2w</blockquote></li></ul>",
    caret: "element:quote@0|text:T2w@0",
    typed: "<ul><li>Pw</li></ul><blockquote>kT2w</blockquote>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><blockquote></blockquote><ul><li><blockquote>T0w</blockquote><hr /><blockquote>T2w</blockquote></li></ul>",
    baseCaret: "text:Pw@2|text:T2w@0",
  },
  {
    shape: "a lined item with a rule",
    place: "click Pw end, ArrowRight, Shift+ArrowDown twice",
    command: "Code",
    placed: "element:listitem@0|text:T2w@0",
    write:
      "<ul><li>Pw</li></ul><pre><code></code></pre><ul><li><pre><code>T0w</code></pre><hr /><pre><code>T2w</code></pre></li></ul>",
    caret: "element:code@0|text:T2w@0",
    typed: "<ul><li>Pw</li></ul><pre><code>kT2w</code></pre>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><pre><code></code></pre><ul><li><pre><code>T0w</code></pre><hr /><pre><code>T2w</code></pre></li></ul>",
    baseCaret: "text:Pw@2|text:T2w@0",
  },
  {
    shape: "a lined item with a rule",
    place: "click T2w end, Shift+ArrowUp twice",
    command: "Heading 2",
    placed: "text:T2w@3|element:listitem@0",
    write:
      "<ul><li>Pw</li></ul><h2></h2><ul><li><h2>T0w</h2><hr /><h2>T2w</h2></li></ul>",
    caret: "text:T2w@3|element:heading@0",
    typed: "<ul><li>Pw</li></ul><h2>k</h2>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><h2></h2><ul><li><h2>T0w</h2><hr /><h2>T2w</h2></li></ul>",
    baseCaret: "text:T2w@3|text:Pw@2",
  },
  {
    shape: "a lined item with a rule",
    place: "click T2w end, Shift+ArrowUp twice",
    command: "Quote",
    placed: "text:T2w@3|element:listitem@0",
    write:
      "<ul><li>Pw</li></ul><blockquote></blockquote><ul><li><blockquote>T0w</blockquote><hr /><blockquote>T2w</blockquote></li></ul>",
    caret: "text:T2w@3|element:quote@0",
    typed: "<ul><li>Pw</li></ul><blockquote>k</blockquote>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><blockquote></blockquote><ul><li><blockquote>T0w</blockquote><hr /><blockquote>T2w</blockquote></li></ul>",
    baseCaret: "text:T2w@3|text:Pw@2",
  },
  {
    shape: "a lined item with a rule",
    place: "click T2w end, Shift+ArrowUp twice",
    command: "Code",
    placed: "text:T2w@3|element:listitem@0",
    write:
      "<ul><li>Pw</li></ul><pre><code></code></pre><ul><li><pre><code>T0w</code></pre><hr /><pre><code>T2w</code></pre></li></ul>",
    caret: "text:T2w@3|element:code@0",
    typed: "<ul><li>Pw</li></ul><pre><code>k</code></pre>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><pre><code></code></pre><ul><li><pre><code>T0w</code></pre><hr /><pre><code>T2w</code></pre></li></ul>",
    baseCaret: "text:T2w@3|text:Pw@2",
  },
  {
    shape: "a lined item with a rule",
    place: "the empty item to T2w@0 by code",
    command: "Heading 2",
    placed: "element:listitem@0|text:T2w@0",
    write:
      "<ul><li>Pw</li></ul><h2></h2><ul><li><h2>T0w</h2><hr /><h2>T2w</h2></li></ul>",
    caret: "element:heading@0|text:T2w@0",
    typed: "<ul><li>Pw</li></ul><h2>kT2w</h2>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><h2></h2><ul><li><h2>T0w</h2><hr /><h2>T2w</h2></li></ul>",
    baseCaret: "text:Pw@2|text:T2w@0",
  },
  {
    shape: "a lined item with a rule",
    place: "the empty item to T2w@0 by code",
    command: "Quote",
    placed: "element:listitem@0|text:T2w@0",
    write:
      "<ul><li>Pw</li></ul><blockquote></blockquote><ul><li><blockquote>T0w</blockquote><hr /><blockquote>T2w</blockquote></li></ul>",
    caret: "element:quote@0|text:T2w@0",
    typed: "<ul><li>Pw</li></ul><blockquote>kT2w</blockquote>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><blockquote></blockquote><ul><li><blockquote>T0w</blockquote><hr /><blockquote>T2w</blockquote></li></ul>",
    baseCaret: "text:Pw@2|text:T2w@0",
  },
  {
    shape: "a lined item with a rule",
    place: "the empty item to T2w@0 by code",
    command: "Code",
    placed: "element:listitem@0|text:T2w@0",
    write:
      "<ul><li>Pw</li></ul><pre><code></code></pre><ul><li><pre><code>T0w</code></pre><hr /><pre><code>T2w</code></pre></li></ul>",
    caret: "element:code@0|text:T2w@0",
    typed: "<ul><li>Pw</li></ul><pre><code>kT2w</code></pre>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><pre><code></code></pre><ul><li><pre><code>T0w</code></pre><hr /><pre><code>T2w</code></pre></li></ul>",
    baseCaret: "text:Pw@2|text:T2w@0",
  },
  {
    shape: "a lined item with a rule",
    place: "T2w@0 to the empty item by code",
    command: "Heading 2",
    placed: "text:T2w@0|element:listitem@0",
    write:
      "<ul><li>Pw</li></ul><h2></h2><ul><li><h2>T0w</h2><hr /><h2>T2w</h2></li></ul>",
    caret: "text:T2w@0|element:heading@0",
    typed: "<ul><li>Pw</li></ul><h2>kT2w</h2>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><h2></h2><ul><li><h2>T0w</h2><hr /><h2>T2w</h2></li></ul>",
    baseCaret: "text:T2w@0|text:Pw@2",
  },
  {
    shape: "a lined item with a rule",
    place: "T2w@0 to the empty item by code",
    command: "Quote",
    placed: "text:T2w@0|element:listitem@0",
    write:
      "<ul><li>Pw</li></ul><blockquote></blockquote><ul><li><blockquote>T0w</blockquote><hr /><blockquote>T2w</blockquote></li></ul>",
    caret: "text:T2w@0|element:quote@0",
    typed: "<ul><li>Pw</li></ul><blockquote>kT2w</blockquote>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><blockquote></blockquote><ul><li><blockquote>T0w</blockquote><hr /><blockquote>T2w</blockquote></li></ul>",
    baseCaret: "text:T2w@0|text:Pw@2",
  },
  {
    shape: "a lined item with a rule",
    place: "T2w@0 to the empty item by code",
    command: "Code",
    placed: "text:T2w@0|element:listitem@0",
    write:
      "<ul><li>Pw</li></ul><pre><code></code></pre><ul><li><pre><code>T0w</code></pre><hr /><pre><code>T2w</code></pre></li></ul>",
    caret: "text:T2w@0|element:code@0",
    typed: "<ul><li>Pw</li></ul><pre><code>kT2w</code></pre>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><pre><code></code></pre><ul><li><pre><code>T0w</code></pre><hr /><pre><code>T2w</code></pre></li></ul>",
    baseCaret: "text:T2w@0|text:Pw@2",
  },
  {
    shape: "a lined item with a rule",
    place: "click Pw@1, Shift+ArrowDown",
    command: "Heading 2",
    placed: "text:Pw@1|element:listitem@0",
    write: "<h2>Pw</h2><h2></h2><ul><li>T0w<hr />T2w</li></ul>",
    caret: "text:Pw@1|element:heading@0",
    typed: "<h2>Pk</h2><ul><li>T0w<hr />T2w</li></ul>",
    by: "U15",
    base: "<h2>Pw</h2><h2></h2><ul><li>T0w<hr />T2w</li></ul>",
    baseCaret: "text:Pw@1|text:T0w@0",
  },
  {
    shape: "a lined item with a rule",
    place: "click Pw@1, Shift+ArrowDown",
    command: "Quote",
    placed: "text:Pw@1|element:listitem@0",
    write:
      "<blockquote>Pw</blockquote><blockquote></blockquote><ul><li>T0w<hr />T2w</li></ul>",
    caret: "text:Pw@1|element:quote@0",
    typed: "<blockquote>Pk</blockquote><ul><li>T0w<hr />T2w</li></ul>",
    by: "U15",
    base: "<blockquote>Pw</blockquote><blockquote></blockquote><ul><li>T0w<hr />T2w</li></ul>",
    baseCaret: "text:Pw@1|text:T0w@0",
  },
  {
    shape: "a lined item with a rule",
    place: "click Pw@1, Shift+ArrowDown",
    command: "Code",
    placed: "text:Pw@1|element:listitem@0",
    write:
      "<pre><code>Pw</code></pre><pre><code></code></pre><ul><li>T0w<hr />T2w</li></ul>",
    caret: "text:Pw@1|element:code@0",
    typed: "<pre><code>Pk</code></pre><ul><li>T0w<hr />T2w</li></ul>",
    by: "U15",
    base: "<pre><code>Pw</code></pre><pre><code></code></pre><ul><li>T0w<hr />T2w</li></ul>",
    baseCaret: "text:Pw@1|text:T0w@0",
  },
  {
    shape: "a lined item with a rule",
    place: "the empty item to Pw@1 by code",
    command: "Heading 2",
    placed: "element:listitem@0|text:Pw@1",
    write: "<h2>Pw</h2><h2></h2><ul><li>T0w<hr />T2w</li></ul>",
    caret: "element:heading@0|text:Pw@1",
    typed: "<h2>Pk</h2><ul><li>T0w<hr />T2w</li></ul>",
    by: "U15",
    base: "<h2>Pw</h2><h2></h2><ul><li>T0w<hr />T2w</li></ul>",
    baseCaret: "text:T0w@0|text:Pw@1",
  },
  {
    shape: "a lined item with a rule",
    place: "the empty item to Pw@1 by code",
    command: "Quote",
    placed: "element:listitem@0|text:Pw@1",
    write:
      "<blockquote>Pw</blockquote><blockquote></blockquote><ul><li>T0w<hr />T2w</li></ul>",
    caret: "element:quote@0|text:Pw@1",
    typed: "<blockquote>Pk</blockquote><ul><li>T0w<hr />T2w</li></ul>",
    by: "U15",
    base: "<blockquote>Pw</blockquote><blockquote></blockquote><ul><li>T0w<hr />T2w</li></ul>",
    baseCaret: "text:T0w@0|text:Pw@1",
  },
  {
    shape: "a lined item with a rule",
    place: "the empty item to Pw@1 by code",
    command: "Code",
    placed: "element:listitem@0|text:Pw@1",
    write:
      "<pre><code>Pw</code></pre><pre><code></code></pre><ul><li>T0w<hr />T2w</li></ul>",
    caret: "element:code@0|text:Pw@1",
    typed: "<pre><code>Pk</code></pre><ul><li>T0w<hr />T2w</li></ul>",
    by: "U15",
    base: "<pre><code>Pw</code></pre><pre><code></code></pre><ul><li>T0w<hr />T2w</li></ul>",
    baseCaret: "text:T0w@0|text:Pw@1",
  },
  {
    shape: "a figure after the list",
    place: "click Pw end, ArrowRight, Shift+Ctrl+End",
    command: "Heading 2",
    placed: "element:listitem@0|text:Nw@2",
    write:
      "<ul><li>Pw</li></ul><h2></h2><figure><img /><figcaption>Fc</figcaption></figure><h2>Nw</h2>",
    caret: "element:heading@0|text:Nw@2",
    typed: "<ul><li>Pw</li></ul><h2>k</h2>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><h2></h2><figure><img /><figcaption>Fc</figcaption></figure><h2>Nw</h2>",
    baseCaret: "text:Pw@2|text:Nw@2",
  },
  {
    shape: "a figure after the list",
    place: "click Pw end, ArrowRight, Shift+Ctrl+End",
    command: "Quote",
    placed: "element:listitem@0|text:Nw@2",
    write:
      "<ul><li>Pw</li></ul><blockquote></blockquote><figure><img /><figcaption>Fc</figcaption></figure><blockquote>Nw</blockquote>",
    caret: "element:quote@0|text:Nw@2",
    typed: "<ul><li>Pw</li></ul><blockquote>k</blockquote>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><blockquote></blockquote><figure><img /><figcaption>Fc</figcaption></figure><blockquote>Nw</blockquote>",
    baseCaret: "text:Pw@2|text:Nw@2",
  },
  {
    shape: "a figure after the list",
    place: "click Pw end, ArrowRight, Shift+Ctrl+End",
    command: "Code",
    placed: "element:listitem@0|text:Nw@2",
    write:
      "<ul><li>Pw</li></ul><pre><code></code></pre><figure><img /><figcaption>Fc</figcaption></figure><pre><code>Nw</code></pre>",
    caret: "element:code@0|text:Nw@2",
    typed: "<ul><li>Pw</li></ul><pre><code>k</code></pre>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><pre><code></code></pre><figure><img /><figcaption>Fc</figcaption></figure><pre><code>Nw</code></pre>",
    baseCaret: "text:Pw@2|text:Nw@2",
  },
  {
    shape: "a figure after the list",
    place: "the empty item to Nw@2 by code",
    command: "Heading 2",
    placed: "element:listitem@0|text:Nw@2",
    write:
      "<ul><li>Pw</li></ul><h2></h2><figure><img /><figcaption>Fc</figcaption></figure><h2>Nw</h2>",
    caret: "element:heading@0|text:Nw@2",
    typed: "<ul><li>Pw</li></ul><h2>k</h2>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><h2></h2><figure><img /><figcaption>Fc</figcaption></figure><h2>Nw</h2>",
    baseCaret: "text:Pw@2|text:Nw@2",
  },
  {
    shape: "a figure after the list",
    place: "the empty item to Nw@2 by code",
    command: "Quote",
    placed: "element:listitem@0|text:Nw@2",
    write:
      "<ul><li>Pw</li></ul><blockquote></blockquote><figure><img /><figcaption>Fc</figcaption></figure><blockquote>Nw</blockquote>",
    caret: "element:quote@0|text:Nw@2",
    typed: "<ul><li>Pw</li></ul><blockquote>k</blockquote>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><blockquote></blockquote><figure><img /><figcaption>Fc</figcaption></figure><blockquote>Nw</blockquote>",
    baseCaret: "text:Pw@2|text:Nw@2",
  },
  {
    shape: "a figure after the list",
    place: "the empty item to Nw@2 by code",
    command: "Code",
    placed: "element:listitem@0|text:Nw@2",
    write:
      "<ul><li>Pw</li></ul><pre><code></code></pre><figure><img /><figcaption>Fc</figcaption></figure><pre><code>Nw</code></pre>",
    caret: "element:code@0|text:Nw@2",
    typed: "<ul><li>Pw</li></ul><pre><code>k</code></pre>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><pre><code></code></pre><figure><img /><figcaption>Fc</figcaption></figure><pre><code>Nw</code></pre>",
    baseCaret: "text:Pw@2|text:Nw@2",
  },
  {
    shape: "a figure after the list",
    place: "Nw@2 to the empty item by code",
    command: "Heading 2",
    placed: "text:Nw@2|element:listitem@0",
    write:
      "<ul><li>Pw</li></ul><h2></h2><figure><img /><figcaption>Fc</figcaption></figure><h2>Nw</h2>",
    caret: "text:Nw@2|element:heading@0",
    typed: "<ul><li>Pw</li></ul><h2>k</h2>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><h2></h2><figure><img /><figcaption>Fc</figcaption></figure><h2>Nw</h2>",
    baseCaret: "text:Nw@2|text:Pw@2",
  },
  {
    shape: "a figure after the list",
    place: "Nw@2 to the empty item by code",
    command: "Quote",
    placed: "text:Nw@2|element:listitem@0",
    write:
      "<ul><li>Pw</li></ul><blockquote></blockquote><figure><img /><figcaption>Fc</figcaption></figure><blockquote>Nw</blockquote>",
    caret: "text:Nw@2|element:quote@0",
    typed: "<ul><li>Pw</li></ul><blockquote>k</blockquote>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><blockquote></blockquote><figure><img /><figcaption>Fc</figcaption></figure><blockquote>Nw</blockquote>",
    baseCaret: "text:Nw@2|text:Pw@2",
  },
  {
    shape: "a figure after the list",
    place: "Nw@2 to the empty item by code",
    command: "Code",
    placed: "text:Nw@2|element:listitem@0",
    write:
      "<ul><li>Pw</li></ul><pre><code></code></pre><figure><img /><figcaption>Fc</figcaption></figure><pre><code>Nw</code></pre>",
    caret: "text:Nw@2|element:code@0",
    typed: "<ul><li>Pw</li></ul><pre><code>k</code></pre>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><pre><code></code></pre><figure><img /><figcaption>Fc</figcaption></figure><pre><code>Nw</code></pre>",
    baseCaret: "text:Nw@2|text:Pw@2",
  },
  {
    shape: "a figure after the list",
    place: "click Pw@1, Shift+ArrowDown",
    command: "Heading 2",
    placed: "text:Pw@1|element:listitem@0",
    write:
      "<h2>Pw</h2><h2></h2><figure><img /><figcaption>Fc</figcaption></figure><p>Nw</p>",
    caret: "text:Pw@1|element:heading@0",
    typed:
      "<h2>Pk</h2><figure><img /><figcaption>Fc</figcaption></figure><p>Nw</p>",
    by: "control",
    base: "<h2>Pw</h2><h2></h2><figure><img /><figcaption>Fc</figcaption></figure><p>Nw</p>",
    baseCaret: "text:Pw@1|element:heading@0",
  },
  {
    shape: "a figure after the list",
    place: "click Pw@1, Shift+ArrowDown",
    command: "Quote",
    placed: "text:Pw@1|element:listitem@0",
    write:
      "<blockquote>Pw</blockquote><blockquote></blockquote><figure><img /><figcaption>Fc</figcaption></figure><p>Nw</p>",
    caret: "text:Pw@1|element:quote@0",
    typed:
      "<blockquote>Pk</blockquote><figure><img /><figcaption>Fc</figcaption></figure><p>Nw</p>",
    by: "control",
    base: "<blockquote>Pw</blockquote><blockquote></blockquote><figure><img /><figcaption>Fc</figcaption></figure><p>Nw</p>",
    baseCaret: "text:Pw@1|element:quote@0",
  },
  {
    shape: "a figure after the list",
    place: "click Pw@1, Shift+ArrowDown",
    command: "Code",
    placed: "text:Pw@1|element:listitem@0",
    write:
      "<pre><code>Pw</code></pre><pre><code></code></pre><figure><img /><figcaption>Fc</figcaption></figure><p>Nw</p>",
    caret: "text:Pw@1|element:code@0",
    typed:
      "<pre><code>Pk</code></pre><figure><img /><figcaption>Fc</figcaption></figure><p>Nw</p>",
    by: "control",
    base: "<pre><code>Pw</code></pre><pre><code></code></pre><figure><img /><figcaption>Fc</figcaption></figure><p>Nw</p>",
    baseCaret: "text:Pw@1|element:code@0",
  },
  {
    shape: "a figure after the list",
    place: "the empty item to Pw@1 by code",
    command: "Heading 2",
    placed: "element:listitem@0|text:Pw@1",
    write:
      "<h2>Pw</h2><h2></h2><figure><img /><figcaption>Fc</figcaption></figure><p>Nw</p>",
    caret: "element:heading@0|text:Pw@1",
    typed:
      "<h2>Pk</h2><figure><img /><figcaption>Fc</figcaption></figure><p>Nw</p>",
    by: "control",
    base: "<h2>Pw</h2><h2></h2><figure><img /><figcaption>Fc</figcaption></figure><p>Nw</p>",
    baseCaret: "element:heading@0|text:Pw@1",
  },
  {
    shape: "a figure after the list",
    place: "the empty item to Pw@1 by code",
    command: "Quote",
    placed: "element:listitem@0|text:Pw@1",
    write:
      "<blockquote>Pw</blockquote><blockquote></blockquote><figure><img /><figcaption>Fc</figcaption></figure><p>Nw</p>",
    caret: "element:quote@0|text:Pw@1",
    typed:
      "<blockquote>Pk</blockquote><figure><img /><figcaption>Fc</figcaption></figure><p>Nw</p>",
    by: "control",
    base: "<blockquote>Pw</blockquote><blockquote></blockquote><figure><img /><figcaption>Fc</figcaption></figure><p>Nw</p>",
    baseCaret: "element:quote@0|text:Pw@1",
  },
  {
    shape: "a figure after the list",
    place: "the empty item to Pw@1 by code",
    command: "Code",
    placed: "element:listitem@0|text:Pw@1",
    write:
      "<pre><code>Pw</code></pre><pre><code></code></pre><figure><img /><figcaption>Fc</figcaption></figure><p>Nw</p>",
    caret: "element:code@0|text:Pw@1",
    typed:
      "<pre><code>Pk</code></pre><figure><img /><figcaption>Fc</figcaption></figure><p>Nw</p>",
    by: "control",
    base: "<pre><code>Pw</code></pre><pre><code></code></pre><figure><img /><figcaption>Fc</figcaption></figure><p>Nw</p>",
    baseCaret: "element:code@0|text:Pw@1",
  },
  {
    shape: "a rule before the list",
    place: "click Pw@1, Shift+ArrowDown",
    command: "Heading 2",
    placed: "text:Pw@1|element:listitem@0",
    write: "<h2>Pw</h2><hr /><h2></h2><ul><li>Nw</li></ul>",
    caret: "text:Pw@1|element:heading@0",
    typed: "<h2>Pk</h2><ul><li>Nw</li></ul>",
    by: "U15",
    base: "<h2>Pw</h2><hr /><h2></h2><ul><li>Nw</li></ul>",
    baseCaret: "text:Pw@1|text:Nw@0",
  },
  {
    shape: "a rule before the list",
    place: "click Pw@1, Shift+ArrowDown",
    command: "Quote",
    placed: "text:Pw@1|element:listitem@0",
    write:
      "<blockquote>Pw</blockquote><hr /><blockquote></blockquote><ul><li>Nw</li></ul>",
    caret: "text:Pw@1|element:quote@0",
    typed: "<blockquote>Pk</blockquote><ul><li>Nw</li></ul>",
    by: "U15",
    base: "<blockquote>Pw</blockquote><hr /><blockquote></blockquote><ul><li>Nw</li></ul>",
    baseCaret: "text:Pw@1|text:Nw@0",
  },
  {
    shape: "a rule before the list",
    place: "click Pw@1, Shift+ArrowDown",
    command: "Code",
    placed: "text:Pw@1|element:listitem@0",
    write:
      "<pre><code>Pw</code></pre><hr /><pre><code></code></pre><ul><li>Nw</li></ul>",
    caret: "text:Pw@1|element:code@0",
    typed: "<pre><code>Pk</code></pre><ul><li>Nw</li></ul>",
    by: "U15",
    base: "<pre><code>Pw</code></pre><hr /><pre><code></code></pre><ul><li>Nw</li></ul>",
    baseCaret: "text:Pw@1|text:Nw@0",
  },
  {
    shape: "a rule before the list",
    place: "click the first item's corner, Shift+ArrowUp",
    command: "Heading 2",
    placed: "element:listitem@0|text:Pw@2",
    write: "<h2>Pw</h2><hr /><h2></h2><ul><li>Nw</li></ul>",
    caret: "element:heading@0|text:Pw@2",
    typed: "<h2>Pwk</h2><ul><li>Nw</li></ul>",
    by: "U15",
    base: "<h2>Pw</h2><hr /><h2></h2><ul><li>Nw</li></ul>",
    baseCaret: "text:Nw@0|text:Pw@2",
  },
  {
    shape: "a rule before the list",
    place: "click the first item's corner, Shift+ArrowUp",
    command: "Quote",
    placed: "element:listitem@0|text:Pw@2",
    write:
      "<blockquote>Pw</blockquote><hr /><blockquote></blockquote><ul><li>Nw</li></ul>",
    caret: "element:quote@0|text:Pw@2",
    typed: "<blockquote>Pwk</blockquote><ul><li>Nw</li></ul>",
    by: "U15",
    base: "<blockquote>Pw</blockquote><hr /><blockquote></blockquote><ul><li>Nw</li></ul>",
    baseCaret: "text:Nw@0|text:Pw@2",
  },
  {
    shape: "a rule before the list",
    place: "click the first item's corner, Shift+ArrowUp",
    command: "Code",
    placed: "element:listitem@0|text:Pw@2",
    write:
      "<pre><code>Pw</code></pre><hr /><pre><code></code></pre><ul><li>Nw</li></ul>",
    caret: "element:code@0|text:Pw@2",
    typed: "<pre><code>Pwk</code></pre><ul><li>Nw</li></ul>",
    by: "U15",
    base: "<pre><code>Pw</code></pre><hr /><pre><code></code></pre><ul><li>Nw</li></ul>",
    baseCaret: "text:Nw@0|text:Pw@2",
  },
  {
    shape: "a rule before the list",
    place: "Pw@1 to the first item by code",
    command: "Heading 2",
    placed: "text:Pw@1|element:listitem@0",
    write: "<h2>Pw</h2><hr /><h2></h2><ul><li>Nw</li></ul>",
    caret: "text:Pw@1|element:heading@0",
    typed: "<h2>Pk</h2><ul><li>Nw</li></ul>",
    by: "U15",
    base: "<h2>Pw</h2><hr /><h2></h2><ul><li>Nw</li></ul>",
    baseCaret: "text:Pw@1|text:Nw@0",
  },
  {
    shape: "a rule before the list",
    place: "Pw@1 to the first item by code",
    command: "Quote",
    placed: "text:Pw@1|element:listitem@0",
    write:
      "<blockquote>Pw</blockquote><hr /><blockquote></blockquote><ul><li>Nw</li></ul>",
    caret: "text:Pw@1|element:quote@0",
    typed: "<blockquote>Pk</blockquote><ul><li>Nw</li></ul>",
    by: "U15",
    base: "<blockquote>Pw</blockquote><hr /><blockquote></blockquote><ul><li>Nw</li></ul>",
    baseCaret: "text:Pw@1|text:Nw@0",
  },
  {
    shape: "a rule before the list",
    place: "Pw@1 to the first item by code",
    command: "Code",
    placed: "text:Pw@1|element:listitem@0",
    write:
      "<pre><code>Pw</code></pre><hr /><pre><code></code></pre><ul><li>Nw</li></ul>",
    caret: "text:Pw@1|element:code@0",
    typed: "<pre><code>Pk</code></pre><ul><li>Nw</li></ul>",
    by: "U15",
    base: "<pre><code>Pw</code></pre><hr /><pre><code></code></pre><ul><li>Nw</li></ul>",
    baseCaret: "text:Pw@1|text:Nw@0",
  },
  {
    shape: "a rule before the list",
    place: "the first item to Pw@1 by code",
    command: "Heading 2",
    placed: "element:listitem@0|text:Pw@1",
    write: "<h2>Pw</h2><hr /><h2></h2><ul><li>Nw</li></ul>",
    caret: "element:heading@0|text:Pw@1",
    typed: "<h2>Pk</h2><ul><li>Nw</li></ul>",
    by: "U15",
    base: "<h2>Pw</h2><hr /><h2></h2><ul><li>Nw</li></ul>",
    baseCaret: "text:Nw@0|text:Pw@1",
  },
  {
    shape: "a rule before the list",
    place: "the first item to Pw@1 by code",
    command: "Quote",
    placed: "element:listitem@0|text:Pw@1",
    write:
      "<blockquote>Pw</blockquote><hr /><blockquote></blockquote><ul><li>Nw</li></ul>",
    caret: "element:quote@0|text:Pw@1",
    typed: "<blockquote>Pk</blockquote><ul><li>Nw</li></ul>",
    by: "U15",
    base: "<blockquote>Pw</blockquote><hr /><blockquote></blockquote><ul><li>Nw</li></ul>",
    baseCaret: "text:Nw@0|text:Pw@1",
  },
  {
    shape: "a rule before the list",
    place: "the first item to Pw@1 by code",
    command: "Code",
    placed: "element:listitem@0|text:Pw@1",
    write:
      "<pre><code>Pw</code></pre><hr /><pre><code></code></pre><ul><li>Nw</li></ul>",
    caret: "element:code@0|text:Pw@1",
    typed: "<pre><code>Pk</code></pre><ul><li>Nw</li></ul>",
    by: "U15",
    base: "<pre><code>Pw</code></pre><hr /><pre><code></code></pre><ul><li>Nw</li></ul>",
    baseCaret: "text:Nw@0|text:Pw@1",
  },
  {
    shape: "a quote with a rule",
    place: "click Pw end, ArrowRight, Shift+Ctrl+End",
    command: "Heading 2",
    placed: "element:listitem@0|text:Q2w@3",
    write:
      "<ul><li>Pw</li></ul><h2></h2><blockquote><h2>Q0w</h2><hr /><h2>Q2w</h2></blockquote>",
    caret: "element:heading@0|text:Q2w@3",
    typed: "<ul><li>Pw</li></ul><h2>k</h2>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><h2></h2><blockquote><h2>Q0w</h2><hr /><h2>Q2w</h2></blockquote>",
    baseCaret: "text:Pw@2|text:Q2w@3",
  },
  {
    shape: "a quote with a rule",
    place: "click Pw end, ArrowRight, Shift+Ctrl+End",
    command: "Quote",
    placed: "element:listitem@0|text:Q2w@3",
    write:
      "<ul><li>Pw</li></ul><blockquote></blockquote><blockquote><blockquote>Q0w</blockquote><hr /><blockquote>Q2w</blockquote></blockquote>",
    caret: "element:quote@0|text:Q2w@3",
    typed: "<ul><li>Pw</li></ul><blockquote>k</blockquote>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><blockquote></blockquote><blockquote><blockquote>Q0w</blockquote><hr /><blockquote>Q2w</blockquote></blockquote>",
    baseCaret: "text:Pw@2|text:Q2w@3",
  },
  {
    shape: "a quote with a rule",
    place: "click Pw end, ArrowRight, Shift+Ctrl+End",
    command: "Code",
    placed: "element:listitem@0|text:Q2w@3",
    write:
      "<ul><li>Pw</li></ul><pre><code></code></pre><blockquote><pre><code>Q0w</code></pre><hr /><pre><code>Q2w</code></pre></blockquote>",
    caret: "element:code@0|text:Q2w@3",
    typed: "<ul><li>Pw</li></ul><pre><code>k</code></pre>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><pre><code></code></pre><blockquote><pre><code>Q0w</code></pre><hr /><pre><code>Q2w</code></pre></blockquote>",
    baseCaret: "text:Pw@2|text:Q2w@3",
  },
  {
    shape: "a quote with a rule",
    place: "click Q2w end, Shift+ArrowUp twice",
    command: "Heading 2",
    placed: "text:Q2w@3|element:listitem@0",
    write:
      "<ul><li>Pw</li></ul><h2></h2><blockquote><h2>Q0w</h2><hr /><h2>Q2w</h2></blockquote>",
    caret: "text:Q2w@3|element:heading@0",
    typed: "<ul><li>Pw</li></ul><h2>k</h2>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><h2></h2><blockquote><h2>Q0w</h2><hr /><h2>Q2w</h2></blockquote>",
    baseCaret: "text:Q2w@3|text:Pw@2",
  },
  {
    shape: "a quote with a rule",
    place: "click Q2w end, Shift+ArrowUp twice",
    command: "Quote",
    placed: "text:Q2w@3|element:listitem@0",
    write: null,
    caret: "text:Q2w@3|element:listitem@0",
    typed: "<ul><li>Pw</li><li>k</li></ul>",
    by: "control",
    base: null,
    baseCaret: "text:Q2w@3|element:listitem@0",
  },
  {
    shape: "a quote with a rule",
    place: "click Q2w end, Shift+ArrowUp twice",
    command: "Code",
    placed: "text:Q2w@3|element:listitem@0",
    write:
      "<ul><li>Pw</li></ul><pre><code></code></pre><blockquote><pre><code>Q0w</code></pre><hr /><pre><code>Q2w</code></pre></blockquote>",
    caret: "text:Q2w@3|element:code@0",
    typed: "<ul><li>Pw</li></ul><pre><code>k</code></pre>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><pre><code></code></pre><blockquote><pre><code>Q0w</code></pre><hr /><pre><code>Q2w</code></pre></blockquote>",
    baseCaret: "text:Q2w@3|text:Pw@2",
  },
  {
    shape: "a quote with a rule",
    place: "the empty item to Q2w@1 by code",
    command: "Heading 2",
    placed: "element:listitem@0|text:Q2w@1",
    write:
      "<ul><li>Pw</li></ul><h2></h2><blockquote><h2>Q0w</h2><hr /><h2>Q2w</h2></blockquote>",
    caret: "element:heading@0|text:Q2w@1",
    typed: "<ul><li>Pw</li></ul><h2>k2w</h2>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><h2></h2><blockquote><h2>Q0w</h2><hr /><h2>Q2w</h2></blockquote>",
    baseCaret: "text:Pw@2|text:Q2w@1",
  },
  {
    shape: "a quote with a rule",
    place: "the empty item to Q2w@1 by code",
    command: "Quote",
    placed: "element:listitem@0|text:Q2w@1",
    write:
      "<ul><li>Pw</li></ul><blockquote></blockquote><blockquote><blockquote>Q0w</blockquote><hr /><blockquote>Q2w</blockquote></blockquote>",
    caret: "element:quote@0|text:Q2w@1",
    typed: "<ul><li>Pw</li></ul><blockquote>k2w</blockquote>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><blockquote></blockquote><blockquote><blockquote>Q0w</blockquote><hr /><blockquote>Q2w</blockquote></blockquote>",
    baseCaret: "text:Pw@2|text:Q2w@1",
  },
  {
    shape: "a quote with a rule",
    place: "the empty item to Q2w@1 by code",
    command: "Code",
    placed: "element:listitem@0|text:Q2w@1",
    write:
      "<ul><li>Pw</li></ul><pre><code></code></pre><blockquote><pre><code>Q0w</code></pre><hr /><pre><code>Q2w</code></pre></blockquote>",
    caret: "element:code@0|text:Q2w@1",
    typed: "<ul><li>Pw</li></ul><pre><code>k2w</code></pre>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><pre><code></code></pre><blockquote><pre><code>Q0w</code></pre><hr /><pre><code>Q2w</code></pre></blockquote>",
    baseCaret: "text:Pw@2|text:Q2w@1",
  },
  {
    shape: "a quote with a rule",
    place: "Q2w@1 to the empty item by code",
    command: "Heading 2",
    placed: "text:Q2w@1|element:listitem@0",
    write:
      "<ul><li>Pw</li></ul><h2></h2><blockquote><h2>Q0w</h2><hr /><h2>Q2w</h2></blockquote>",
    caret: "text:Q2w@1|element:heading@0",
    typed: "<ul><li>Pw</li></ul><h2>k2w</h2>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><h2></h2><blockquote><h2>Q0w</h2><hr /><h2>Q2w</h2></blockquote>",
    baseCaret: "text:Q2w@1|text:Pw@2",
  },
  {
    shape: "a quote with a rule",
    place: "Q2w@1 to the empty item by code",
    command: "Quote",
    placed: "text:Q2w@1|element:listitem@0",
    write: null,
    caret: "text:Q2w@1|element:listitem@0",
    typed: "<ul><li>Pw</li><li>k2w</li></ul>",
    by: "control",
    base: null,
    baseCaret: "text:Q2w@1|element:listitem@0",
  },
  {
    shape: "a quote with a rule",
    place: "Q2w@1 to the empty item by code",
    command: "Code",
    placed: "text:Q2w@1|element:listitem@0",
    write:
      "<ul><li>Pw</li></ul><pre><code></code></pre><blockquote><pre><code>Q0w</code></pre><hr /><pre><code>Q2w</code></pre></blockquote>",
    caret: "text:Q2w@1|element:code@0",
    typed: "<ul><li>Pw</li></ul><pre><code>k2w</code></pre>",
    by: "U15",
    base: "<ul><li>Pw</li></ul><pre><code></code></pre><blockquote><pre><code>Q0w</code></pre><hr /><pre><code>Q2w</code></pre></blockquote>",
    baseCaret: "text:Q2w@1|text:Pw@2",
  },
  {
    shape: "a quote with a rule",
    place: "click Pw@1, Shift+ArrowDown",
    command: "Heading 2",
    placed: "text:Pw@1|element:listitem@0",
    write:
      "<h2>Pw</h2><h2></h2><blockquote><p>Q0w</p><hr /><p>Q2w</p></blockquote>",
    caret: "text:Pw@1|element:heading@0",
    typed: "<h2>Pk</h2><blockquote><p>Q0w</p><hr /><p>Q2w</p></blockquote>",
    by: "control",
    base: "<h2>Pw</h2><h2></h2><blockquote><p>Q0w</p><hr /><p>Q2w</p></blockquote>",
    baseCaret: "text:Pw@1|element:heading@0",
  },
  {
    shape: "a quote with a rule",
    place: "click Pw@1, Shift+ArrowDown",
    command: "Quote",
    placed: "text:Pw@1|element:listitem@0",
    write:
      "<blockquote>Pw</blockquote><blockquote></blockquote><blockquote><p>Q0w</p><hr /><p>Q2w</p></blockquote>",
    caret: "text:Pw@1|element:quote@0",
    typed:
      "<blockquote>Pk</blockquote><blockquote><p>Q0w</p><hr /><p>Q2w</p></blockquote>",
    by: "control",
    base: "<blockquote>Pw</blockquote><blockquote></blockquote><blockquote><p>Q0w</p><hr /><p>Q2w</p></blockquote>",
    baseCaret: "text:Pw@1|element:quote@0",
  },
  {
    shape: "a quote with a rule",
    place: "click Pw@1, Shift+ArrowDown",
    command: "Code",
    placed: "text:Pw@1|element:listitem@0",
    write:
      "<pre><code>Pw</code></pre><pre><code></code></pre><blockquote><p>Q0w</p><hr /><p>Q2w</p></blockquote>",
    caret: "text:Pw@1|element:code@0",
    typed:
      "<pre><code>Pk</code></pre><blockquote><p>Q0w</p><hr /><p>Q2w</p></blockquote>",
    by: "control",
    base: "<pre><code>Pw</code></pre><pre><code></code></pre><blockquote><p>Q0w</p><hr /><p>Q2w</p></blockquote>",
    baseCaret: "text:Pw@1|element:code@0",
  },
  {
    shape: "a quote with a rule",
    place: "the empty item to Pw@1 by code",
    command: "Heading 2",
    placed: "element:listitem@0|text:Pw@1",
    write:
      "<h2>Pw</h2><h2></h2><blockquote><p>Q0w</p><hr /><p>Q2w</p></blockquote>",
    caret: "element:heading@0|text:Pw@1",
    typed: "<h2>Pk</h2><blockquote><p>Q0w</p><hr /><p>Q2w</p></blockquote>",
    by: "control",
    base: "<h2>Pw</h2><h2></h2><blockquote><p>Q0w</p><hr /><p>Q2w</p></blockquote>",
    baseCaret: "element:heading@0|text:Pw@1",
  },
  {
    shape: "a quote with a rule",
    place: "the empty item to Pw@1 by code",
    command: "Quote",
    placed: "element:listitem@0|text:Pw@1",
    write:
      "<blockquote>Pw</blockquote><blockquote></blockquote><blockquote><p>Q0w</p><hr /><p>Q2w</p></blockquote>",
    caret: "element:quote@0|text:Pw@1",
    typed:
      "<blockquote>Pk</blockquote><blockquote><p>Q0w</p><hr /><p>Q2w</p></blockquote>",
    by: "control",
    base: "<blockquote>Pw</blockquote><blockquote></blockquote><blockquote><p>Q0w</p><hr /><p>Q2w</p></blockquote>",
    baseCaret: "element:quote@0|text:Pw@1",
  },
  {
    shape: "a quote with a rule",
    place: "the empty item to Pw@1 by code",
    command: "Code",
    placed: "element:listitem@0|text:Pw@1",
    write:
      "<pre><code>Pw</code></pre><pre><code></code></pre><blockquote><p>Q0w</p><hr /><p>Q2w</p></blockquote>",
    caret: "element:code@0|text:Pw@1",
    typed:
      "<pre><code>Pk</code></pre><blockquote><p>Q0w</p><hr /><p>Q2w</p></blockquote>",
    by: "control",
    base: "<pre><code>Pw</code></pre><pre><code></code></pre><blockquote><p>Q0w</p><hr /><p>Q2w</p></blockquote>",
    baseCaret: "element:code@0|text:Pw@1",
  },
];
