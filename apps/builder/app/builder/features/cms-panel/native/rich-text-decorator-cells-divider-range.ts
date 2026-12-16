// R2, Task 6b (U13): the cells of Divider over a range. Divider over a
// non-collapsed range acts as Divider at a collapsed caret at the range's
// start (its first point in document order, whichever end is the anchor),
// with the caret's resolution there (D18 in a lined container, section 6's
// edge-caret row elsewhere); the range's content is kept and no empty list,
// item, quote, heading or code copy is left (T2). Each cell is run as a
// forward range and as its reversed twin, which give the same write, caret
// and letter after. The shapes are Task 6b Step 1's and its review's point
// 6; the `toolbar set` cells are the toolbar record set's Divider records
// over a whole word that held an empty container at `<base>`. `controls`
// names the directions `<base>` already writes this for (measured at
// `<base>`, Task 6b Step 1). `by` names a ruling or open item the start's
// place falls on besides U13 and T2.
import { act } from "react-dom/test-utils";
import { expect } from "vitest";
import {
  $createRangeSelection,
  $getRoot,
  $isElementNode,
  $isTextNode,
  $setSelection,
  type ElementNode,
  type LexicalNode,
} from "lexical";
import { click, editable, editorOf, settle } from "./rich-text-test-harness";
import { $baselinePoint, type Step } from "./rich-text-line-test-kit";

/**
 * A range end: a text point in the first text `text`; an element point on
 * the `nth` node of type `on`; or the baseline point `at` on the `item`th
 * list item (spec section 10, "How a point is named").
 */
export type RangeEnd =
  | { text: string; offset: number }
  | { on: string; offset: number; nth?: number }
  | { item: number; at: number };

export type DividerRangeCell = {
  name: string;
  stored: string;
  /** The range's first point in document order. */
  start: RangeEnd;
  end: RangeEnd;
  write: string;
  caret: string;
  typed: string;
  by?: string;
  controls: Array<"forward" | "backward">;
};

const $all = () => {
  const out: LexicalNode[] = [];
  const walk = (node: LexicalNode) => {
    out.push(node);
    if ($isElementNode(node)) {
      node.getChildren().forEach(walk);
    }
  };
  walk($getRoot());
  return out;
};

const $pointOf = (end: RangeEnd) => {
  if ("text" in end) {
    const text = $all().find(
      (node) => $isTextNode(node) && node.getTextContent() === end.text
    );
    expect(text, end.text).toBeDefined();
    return { key: text!.getKey(), offset: end.offset, type: "text" as const };
  }
  if ("on" in end) {
    const node = $all().filter((one) => one.getType() === end.on)[end.nth ?? 0];
    expect(node, end.on).toBeDefined();
    return { key: node.getKey(), offset: end.offset, type: "element" as const };
  }
  const item = $all().filter((one) => one.getType() === "listitem")[end.item];
  expect(item, `list item ${end.item}`).toBeDefined();
  return {
    ...$baselinePoint(item as ElementNode, end.at),
    type: "element" as const,
  };
};

/** A range from `anchor` to `focus`, set directly after a real click on the field. */
export const rangeBetween =
  (anchor: RangeEnd, focus: RangeEnd): Step =>
  async () => {
    await click(editable());
    await act(async () => {
      editorOf()!.update(() => {
        const from = $pointOf(anchor);
        const to = $pointOf(focus);
        const selection = $createRangeSelection();
        selection.anchor.set(from.key, from.offset, from.type);
        selection.focus.set(to.key, to.offset, to.type);
        $setSelection(selection);
      });
    });
    await settle();
  };

export const DIVIDER_RANGE_CELLS: DividerRangeCell[] = [
  {
    name: "root one text",
    stored: "<p>T0w</p><p>T1w</p>",
    start: { text: "T0w", offset: 1 },
    end: { text: "T0w", offset: 2 },
    write: "<p>T</p><hr /><p>0w</p><p>T1w</p>",
    caret: "text:0w@0",
    typed: "<p>T</p><hr /><p>k0w</p><p>T1w</p>",
    controls: ["backward"],
  },
  {
    name: "root two blocks",
    stored: "<p>T0w</p><p>T1w</p>",
    start: { text: "T0w", offset: 1 },
    end: { text: "T1w", offset: 2 },
    write: "<p>T</p><hr /><p>0w</p><p>T1w</p>",
    caret: "text:0w@0",
    typed: "<p>T</p><hr /><p>k0w</p><p>T1w</p>",
    controls: ["backward"],
  },
  {
    name: "root last block whole",
    stored: "<p>T0w</p><p>T1w</p>",
    start: { text: "T1w", offset: 0 },
    end: { text: "T1w", offset: 3 },
    write: "<p>T0w</p><hr /><p>T1w</p>",
    caret: "text:T1w@0",
    typed: "<p>T0w</p><hr /><p>kT1w</p>",
    controls: [],
  },
  {
    name: "root first block whole",
    stored: "<p>T0w</p><p>T1w</p>",
    start: { text: "T0w", offset: 0 },
    end: { text: "T0w", offset: 3 },
    write: "<hr /><p>T0w</p><p>T1w</p>",
    caret: "text:T0w@0",
    typed: "<hr /><p>kT0w</p><p>T1w</p>",
    controls: [],
  },
  {
    name: "heading inside",
    stored: "<h2>H0w</h2><p>T1w</p>",
    start: { text: "H0w", offset: 1 },
    end: { text: "H0w", offset: 3 },
    write: "<h2>H</h2><hr /><h2>0w</h2><p>T1w</p>",
    caret: "text:0w@0",
    typed: "<h2>H</h2><hr /><h2>k0w</h2><p>T1w</p>",
    controls: ["backward"],
  },
  {
    name: "heading into paragraph",
    stored: "<h2>H0w</h2><p>T1w</p>",
    start: { text: "H0w", offset: 1 },
    end: { text: "T1w", offset: 1 },
    write: "<h2>H</h2><hr /><h2>0w</h2><p>T1w</p>",
    caret: "text:0w@0",
    typed: "<h2>H</h2><hr /><h2>k0w</h2><p>T1w</p>",
    controls: ["backward"],
  },
  {
    name: "heading end into paragraph",
    stored: "<h2>H0w</h2><p>T1w</p>",
    start: { text: "H0w", offset: 3 },
    end: { text: "T1w", offset: 3 },
    write: "<h2>H0w</h2><hr /><p>T1w</p>",
    caret: "text:T1w@0",
    typed: "<h2>H0w</h2><hr /><p>kT1w</p>",
    controls: [],
  },
  {
    name: "code whole",
    stored: "<pre><code>C0w</code></pre><p>T1w</p>",
    start: { text: "C0w", offset: 0 },
    end: { text: "C0w", offset: 3 },
    write: "<hr /><pre><code>C0w</code></pre><p>T1w</p>",
    caret: "text:C0w@0",
    typed: "<hr /><pre><code>kC0w</code></pre><p>T1w</p>",
    controls: [],
  },
  {
    name: "code inside",
    stored: "<pre><code>C0w</code></pre><p>T1w</p>",
    start: { text: "C0w", offset: 1 },
    end: { text: "C0w", offset: 2 },
    write:
      "<pre><code>C</code></pre><hr /><pre><code>0w</code></pre><p>T1w</p>",
    caret: "text:0w@0",
    typed:
      "<pre><code>C</code></pre><hr /><pre><code>k0w</code></pre><p>T1w</p>",
    controls: ["backward"],
  },
  {
    name: "code into list",
    stored: "<pre><code>C0w</code></pre><ul><li>Pw</li></ul>",
    start: { text: "C0w", offset: 1 },
    end: { text: "Pw", offset: 1 },
    write:
      "<pre><code>C</code></pre><hr /><pre><code>0w</code></pre><ul><li>Pw</li></ul>",
    caret: "text:0w@0",
    typed:
      "<pre><code>C</code></pre><hr /><pre><code>k0w</code></pre><ul><li>Pw</li></ul>",
    controls: ["backward"],
  },
  {
    name: "quote two paragraphs",
    stored: "<blockquote><p>Q0a</p><p>Q0b</p></blockquote><p>T1w</p>",
    start: { text: "Q0a", offset: 1 },
    end: { text: "Q0b", offset: 2 },
    write:
      "<blockquote><p>Q</p></blockquote><hr /><blockquote><p>0a</p><p>Q0b</p></blockquote><p>T1w</p>",
    caret: "text:0a@0",
    typed:
      "<blockquote><p>Q</p></blockquote><hr /><blockquote><p>k0a</p><p>Q0b</p></blockquote><p>T1w</p>",
    controls: ["backward"],
  },
  {
    name: "ul two items",
    stored: "<ul><li>Pw</li><li>Mw</li><li>Nw</li></ul>",
    start: { text: "Pw", offset: 1 },
    end: { text: "Mw", offset: 1 },
    write: "<ul><li>P</li></ul><hr /><ul><li>w</li><li>Mw</li><li>Nw</li></ul>",
    caret: "text:w@0",
    typed:
      "<ul><li>P</li></ul><hr /><ul><li>kw</li><li>Mw</li><li>Nw</li></ul>",
    controls: ["backward"],
  },
  {
    name: "ul last item",
    stored: "<ul><li>Pw</li><li>Mw</li><li>Nw</li></ul>",
    start: { text: "Nw", offset: 0 },
    end: { text: "Nw", offset: 2 },
    write: "<ul><li>Pw</li><li>Mw</li></ul><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed: "<ul><li>Pw</li><li>Mw</li></ul><hr /><ul><li>kNw</li></ul>",
    controls: ["forward"],
  },
  {
    name: "ol across",
    stored: "<ol><li>Pw</li><li>Mw</li><li>Nw</li></ol>",
    start: { text: "Mw", offset: 0 },
    end: { text: "Nw", offset: 2 },
    write: "<ol><li>Pw</li></ol><hr /><ol><li>Mw</li><li>Nw</li></ol>",
    caret: "text:Mw@0",
    typed: "<ol><li>Pw</li></ol><hr /><ol><li>kMw</li><li>Nw</li></ol>",
    by: "U6",
    controls: [],
  },
  {
    name: "nested items",
    stored: "<ul><li>Aw<ul><li>Bw</li><li>Cw</li></ul></li><li>Dw</li></ul>",
    start: { text: "Bw", offset: 0 },
    end: { text: "Cw", offset: 2 },
    write:
      "<ul><li>Aw</li></ul><hr /><ul><li><ul><li>Bw</li><li>Cw</li></ul></li><li>Dw</li></ul>",
    caret: "text:Bw@0",
    typed:
      "<ul><li>Aw</li></ul><hr /><ul><li><ul><li>kBw</li><li>Cw</li></ul></li><li>Dw</li></ul>",
    controls: [],
  },
  {
    name: "ul whole content",
    stored: "<ul><li>Pw</li><li>Nw</li></ul>",
    start: { text: "Pw", offset: 0 },
    end: { text: "Nw", offset: 2 },
    write: "<hr /><ul><li>Pw</li><li>Nw</li></ul>",
    caret: "text:Pw@0",
    typed: "<hr /><ul><li>kPw</li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "link both ends inside",
    stored: '<p>T0w<a href="https://example.org/a">Lkw</a>T2w</p>',
    start: { text: "Lkw", offset: 1 },
    end: { text: "Lkw", offset: 2 },
    write: "<p>T0w<a>L</a></p><hr /><p><a>kw</a>T2w</p>",
    caret: "text:kw@0",
    typed: "<p>T0w<a>L</a></p><hr /><p>k<a>kw</a>T2w</p>",
    by: "D10",
    controls: ["backward"],
  },
  {
    name: "rule, image and figure covered",
    stored:
      '<p>T0w<img src="https://cdn.example.org/x.png" alt="" width="2" height="3" /></p><hr><figure><img src="https://cdn.example.org/f.png" alt="F" width="2" height="3" /><figcaption>Fc</figcaption></figure><p>T3w</p>',
    start: { text: "T0w", offset: 1 },
    end: { text: "T3w", offset: 2 },
    write:
      "<p>T</p><hr /><p>0w<img /></p><hr /><figure><img /><figcaption>Fc</figcaption></figure><p>T3w</p>",
    caret: "text:0w@0",
    typed:
      "<p>T</p><hr /><p>k0w<img /></p><hr /><figure><img /><figcaption>Fc</figcaption></figure><p>T3w</p>",
    controls: ["backward"],
  },
  {
    name: "empty paragraph start",
    stored: "<p>T0w</p><p></p><p>T2w</p>",
    start: { on: "paragraph", offset: 0, nth: 1 },
    end: { text: "T2w", offset: 2 },
    write: "<p>T0w</p><p></p><hr /><p>T2w</p>",
    caret: "text:T2w@0",
    typed: "<p>T0w</p><p></p><hr /><p>kT2w</p>",
    by: "U5",
    controls: [],
  },
  {
    name: "nothing once resolved",
    stored: "<p>T0w</p><p>T1w</p>",
    start: { text: "T0w", offset: 3 },
    end: { on: "paragraph", offset: 1 },
    write: "<p>T0w</p><hr /><p></p><p>T1w</p>",
    caret: "element:paragraph@0",
    typed: "<p>T0w</p><hr /><p>k</p><p>T1w</p>",
    by: "O6",
    controls: ["forward", "backward"],
  },
  {
    name: "root before a rule",
    stored: "<p>T0w</p><hr><p>T2w</p>",
    start: { on: "root", offset: 1 },
    end: { text: "T2w", offset: 2 },
    write: "<p>T0w</p><hr /><p></p><hr /><p>T2w</p>",
    caret: "element:paragraph@0",
    typed: "<p>T0w</p><hr /><p>k</p><hr /><p>T2w</p>",
    by: "O6",
    controls: [],
  },
  {
    name: "root after a rule",
    stored: "<p>T0w</p><hr><p>T2w</p>",
    start: { on: "root", offset: 2 },
    end: { text: "T2w", offset: 2 },
    write: "<p>T0w</p><hr /><hr /><p>T2w</p>",
    caret: "text:T2w@0",
    typed: "<p>T0w</p><hr /><hr /><p>kT2w</p>",
    controls: [],
  },
  {
    name: "root between two rules",
    stored: "<p>T0w</p><hr><hr><p>T4w</p>",
    start: { on: "root", offset: 2 },
    end: { text: "T4w", offset: 2 },
    write: "<p>T0w</p><hr /><p></p><hr /><p></p><hr /><p>T4w</p>",
    caret: "element:paragraph@0",
    typed: "<p>T0w</p><hr /><p></p><hr /><p>k</p><hr /><p>T4w</p>",
    by: "O5",
    controls: [],
  },
  {
    name: "to the root after the last rule",
    stored: "<p>T0w</p><hr>",
    start: { text: "T0w", offset: 1 },
    end: { on: "root", offset: 2 },
    write: "<p>T</p><hr /><p>0w</p><hr />",
    caret: "text:0w@0",
    typed: "<p>T</p><hr /><p>k0w</p><hr />",
    controls: ["backward"],
  },
  {
    name: "a quote's start edge",
    stored: "<p>Pw</p><blockquote><p>Q0w</p></blockquote><p>Nw</p>",
    start: { on: "quote", offset: 0 },
    end: { text: "Q0w", offset: 2 },
    write: "<p>Pw</p><hr /><blockquote><p>Q0w</p></blockquote><p>Nw</p>",
    caret: "text:Q0w@0",
    typed: "<p>Pw</p><hr /><blockquote><p>kQ0w</p></blockquote><p>Nw</p>",
    controls: [],
  },
  {
    name: "after a quote's last rule",
    stored: "<p>Pw</p><blockquote><p>X1w</p><hr></blockquote><p>Nw</p>",
    start: { on: "quote", offset: 2 },
    end: { text: "Nw", offset: 1 },
    write:
      "<p>Pw</p><blockquote><p>X1w</p><hr /><p></p></blockquote><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed:
      "<p>Pw</p><blockquote><p>X1w</p><hr /><p></p></blockquote><hr /><p>kNw</p>",
    by: "U1, U5",
    controls: [],
  },
  {
    name: "between a quote's two last rules",
    stored: "<p>Pw</p><blockquote><p>X1w</p><hr><hr></blockquote><p>Nw</p>",
    start: { on: "quote", offset: 2 },
    end: { text: "Nw", offset: 1 },
    write:
      "<p>Pw</p><blockquote><p>X1w</p><hr /></blockquote><hr /><blockquote><p></p><hr /></blockquote><p>Nw</p>",
    caret: "element:paragraph@0",
    typed:
      "<p>Pw</p><blockquote><p>X1w</p><hr /></blockquote><hr /><blockquote><p>k</p><hr /></blockquote><p>Nw</p>",
    by: "U1, O22",
    controls: [],
  },
  {
    name: "a paragraph led by an image",
    stored:
      '<p>Pw</p><p><img src="https://cdn.example.org/x.png" alt="" width="2" height="3" />T1w</p>',
    start: { on: "paragraph", offset: 0, nth: 1 },
    end: { text: "T1w", offset: 2 },
    write: "<p>Pw</p><hr /><p><img />T1w</p>",
    caret: "element:paragraph@0",
    typed: "<p>Pw</p><hr /><p>k<img />T1w</p>",
    controls: [],
  },
  {
    name: "TRT across its rule",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    start: { text: "T0w", offset: 1 },
    end: { text: "T2w", offset: 1 },
    write:
      "<ul><li>Pw</li><li>T</li></ul><hr /><ul><li>0w<hr />T2w</li><li>Nw</li></ul>",
    caret: "text:0w@0",
    typed:
      "<ul><li>Pw</li><li>T</li></ul><hr /><ul><li>k0w<hr />T2w</li><li>Nw</li></ul>",
    controls: ["backward"],
  },
  {
    name: "a lined item into the next",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote>T1w</li><li>Nw</li></ul>",
    start: { text: "Q0w", offset: 1 },
    end: { text: "Nw", offset: 1 },
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q</p></blockquote></li></ul><hr /><ul><li><blockquote><p>0w</p></blockquote>T1w</li><li>Nw</li></ul>",
    caret: "text:0w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q</p></blockquote></li></ul><hr /><ul><li><blockquote><p>k0w</p></blockquote>T1w</li><li>Nw</li></ul>",
    controls: ["backward"],
  },
  {
    name: "TR item@1",
    stored: "<ul><li>Pw</li><li>T0w<hr></li><li>Nw</li></ul>",
    start: { item: 1, at: 1 },
    end: { text: "Nw", offset: 1 },
    write:
      "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li><hr /></li><li>Nw</li></ul>",
    caret: "element:listitem@0",
    typed:
      "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li>k<hr /></li><li>Nw</li></ul>",
    controls: ["backward"],
  },
  {
    name: "TR item@2",
    stored: "<ul><li>Pw</li><li>T0w<hr></li><li>Nw</li></ul>",
    start: { item: 1, at: 2 },
    end: { text: "Nw", offset: 1 },
    write: "<ul><li>Pw</li><li>T0w<hr /></li></ul><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed: "<ul><li>Pw</li><li>T0w<hr /></li></ul><hr /><ul><li>kNw</li></ul>",
    controls: [],
  },
  {
    name: "RT item@0",
    stored: "<ul><li>Pw</li><li><hr>T1w</li><li>Nw</li></ul>",
    start: { item: 1, at: 0 },
    end: { text: "T1w", offset: 2 },
    write: "<ul><li>Pw</li></ul><hr /><ul><li><hr />T1w</li><li>Nw</li></ul>",
    caret: "element:listitem@0",
    typed: "<ul><li>Pw</li></ul><hr /><ul><li>k<hr />T1w</li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "RT item@1",
    stored: "<ul><li>Pw</li><li><hr>T1w</li><li>Nw</li></ul>",
    start: { item: 1, at: 1 },
    end: { text: "T1w", offset: 2 },
    write:
      "<ul><li>Pw</li><li><hr /></li></ul><hr /><ul><li>T1w</li><li>Nw</li></ul>",
    caret: "text:T1w@0",
    typed:
      "<ul><li>Pw</li><li><hr /></li></ul><hr /><ul><li>kT1w</li><li>Nw</li></ul>",
    controls: ["backward"],
  },
  {
    name: "RR item@1",
    stored: "<ul><li>Pw</li><li><hr><hr></li><li>Nw</li></ul>",
    start: { item: 1, at: 1 },
    end: { text: "Nw", offset: 1 },
    write:
      "<ul><li>Pw</li><li><hr /></li></ul><hr /><ul><li><hr /></li><li>Nw</li></ul>",
    caret: "element:listitem@0",
    typed:
      "<ul><li>Pw</li><li><hr /></li></ul><hr /><ul><li>k<hr /></li><li>Nw</li></ul>",
    controls: ["backward"],
  },
  {
    name: "QR item@1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr></li><li>Nw</li></ul>",
    start: { item: 1, at: 1 },
    end: { text: "Nw", offset: 1 },
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote></li></ul><hr /><ul><li><hr /></li><li>Nw</li></ul>",
    caret: "element:listitem@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote></li></ul><hr /><ul><li>k<hr /></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "RQ item@1",
    stored:
      "<ul><li>Pw</li><li><hr><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    start: { item: 1, at: 1 },
    end: { text: "Nw", offset: 1 },
    write:
      "<ul><li>Pw</li><li><hr /></li></ul><hr /><ul><li><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:Q1w@0",
    typed:
      "<ul><li>Pw</li><li><hr /></li></ul><hr /><ul><li><blockquote><p>kQ1w</p></blockquote></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "QBR item@1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><br><hr></li><li>Nw</li></ul>",
    start: { item: 1, at: 1 },
    end: { text: "Nw", offset: 1 },
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote></li></ul><hr /><ul><li><br /><hr /></li><li>Nw</li></ul>",
    caret: "element:listitem@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote></li></ul><hr /><ul><li>k<br /><hr /></li><li>Nw</li></ul>",
    controls: ["backward"],
  },
  {
    name: "QBR item@2",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><br><hr></li><li>Nw</li></ul>",
    start: { item: 1, at: 2 },
    end: { text: "Nw", offset: 1 },
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><br /></li></ul><hr /><ul><li><hr /></li><li>Nw</li></ul>",
    caret: "element:listitem@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><br /></li></ul><hr /><ul><li>k<hr /></li><li>Nw</li></ul>",
    controls: ["backward"],
  },
  {
    name: "TRT item@1",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    start: { item: 1, at: 1 },
    end: { text: "Nw", offset: 1 },
    write:
      "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li><hr />T2w</li><li>Nw</li></ul>",
    caret: "element:listitem@0",
    typed:
      "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li>k<hr />T2w</li><li>Nw</li></ul>",
    controls: ["backward"],
  },
  {
    name: "TRT item@2",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    start: { item: 1, at: 2 },
    end: { text: "Nw", offset: 1 },
    write:
      "<ul><li>Pw</li><li>T0w<hr /></li></ul><hr /><ul><li>T2w</li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed:
      "<ul><li>Pw</li><li>T0w<hr /></li></ul><hr /><ul><li>kT2w</li><li>Nw</li></ul>",
    controls: ["backward"],
  },
  {
    name: "QTR, the whole item",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote>T1w<hr></li><li>Nw</li></ul>",
    start: { item: 1, at: 0 },
    end: { item: 1, at: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>Q0w</p></blockquote>T1w<hr /></li><li>Nw</li></ul>",
    caret: "text:Q0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>kQ0w</p></blockquote>T1w<hr /></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "an image-led lined item",
    stored:
      '<ul><li>Pw</li><li><img src="https://cdn.example.org/x.png" alt="" width="2" height="3" />T1w<hr></li><li>Nw</li></ul>',
    start: { item: 1, at: 0 },
    end: { text: "T1w", offset: 2 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><img />T1w<hr /></li><li>Nw</li></ul>",
    caret: "element:listitem@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li>k<img />T1w<hr /></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "a lined quote across its rule",
    stored: "<blockquote>X0w<hr>X2w</blockquote>",
    start: { text: "X0w", offset: 1 },
    end: { text: "X2w", offset: 1 },
    write:
      "<blockquote>X</blockquote><hr /><blockquote>0w<hr />X2w</blockquote>",
    caret: "text:0w@0",
    typed:
      "<blockquote>X</blockquote><hr /><blockquote>k0w<hr />X2w</blockquote>",
    controls: ["backward"],
  },
  {
    name: "toolbar set Q",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote></li><li>Nw</li></ul>",
    start: { text: "Q0w", offset: 0 },
    end: { text: "Q0w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>Q0w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:Q0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>kQ0w</p></blockquote></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set H",
    stored: "<ul><li>Pw</li><li><h3>H0w</h3></li><li>Nw</li></ul>",
    start: { text: "H0w", offset: 0 },
    end: { text: "H0w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><h3>H0w</h3></li><li>Nw</li></ul>",
    caret: "text:H0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><h3>kH0w</h3></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set C",
    stored:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre></li><li>Nw</li></ul>",
    start: { text: "C0w", offset: 0 },
    end: { text: "C0w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><pre><code>C0w</code></pre></li><li>Nw</li></ul>",
    caret: "text:C0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><pre><code>kC0w</code></pre></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set TQ",
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    start: { text: "T0w", offset: 0 },
    end: { text: "Q1w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li>T0w<blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:T0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li>kT0w<blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set QQ",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    start: { text: "Q0w", offset: 0 },
    end: { text: "Q1w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>Q0w</p></blockquote><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:Q0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>kQ0w</p></blockquote><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set QR",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr></li><li>Nw</li></ul>",
    start: { text: "Q0w", offset: 0 },
    end: { text: "Q0w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>Q0w</p></blockquote><hr /></li><li>Nw</li></ul>",
    caret: "text:Q0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>kQ0w</p></blockquote><hr /></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set QL",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><ul><li>L1w</li></ul></li><li>Nw</li></ul>",
    start: { text: "Q0w", offset: 0 },
    end: { text: "L1w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>Q0w</p></blockquote><ul><li>L1w</li></ul></li><li>Nw</li></ul>",
    caret: "text:Q0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>kQ0w</p></blockquote><ul><li>L1w</li></ul></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set QB",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><br></li><li>Nw</li></ul>",
    start: { text: "Q0w", offset: 0 },
    end: { text: "Q0w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>Q0w</p></blockquote><br /></li><li>Nw</li></ul>",
    caret: "text:Q0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>kQ0w</p></blockquote><br /></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set HQ",
    stored:
      "<ul><li>Pw</li><li><h3>H0w</h3><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    start: { text: "H0w", offset: 0 },
    end: { text: "Q1w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><h3>H0w</h3><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:H0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><h3>kH0w</h3><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set HR",
    stored: "<ul><li>Pw</li><li><h3>H0w</h3><hr></li><li>Nw</li></ul>",
    start: { text: "H0w", offset: 0 },
    end: { text: "H0w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><h3>H0w</h3><hr /></li><li>Nw</li></ul>",
    caret: "text:H0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><h3>kH0w</h3><hr /></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set HL",
    stored:
      "<ul><li>Pw</li><li><h3>H0w</h3><ul><li>L1w</li></ul></li><li>Nw</li></ul>",
    start: { text: "H0w", offset: 0 },
    end: { text: "L1w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><h3>H0w</h3><ul><li>L1w</li></ul></li><li>Nw</li></ul>",
    caret: "text:H0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><h3>kH0w</h3><ul><li>L1w</li></ul></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set HB",
    stored: "<ul><li>Pw</li><li><h3>H0w</h3><br></li><li>Nw</li></ul>",
    start: { text: "H0w", offset: 0 },
    end: { text: "H0w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><h3>H0w</h3><br /></li><li>Nw</li></ul>",
    caret: "text:H0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><h3>kH0w</h3><br /></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set CQ",
    stored:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    start: { text: "C0w", offset: 0 },
    end: { text: "Q1w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><pre><code>C0w</code></pre><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:C0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><pre><code>kC0w</code></pre><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set CR",
    stored:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre><hr></li><li>Nw</li></ul>",
    start: { text: "C0w", offset: 0 },
    end: { text: "C0w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><pre><code>C0w</code></pre><hr /></li><li>Nw</li></ul>",
    caret: "text:C0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><pre><code>kC0w</code></pre><hr /></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set CL",
    stored:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre><ul><li>L1w</li></ul></li><li>Nw</li></ul>",
    start: { text: "C0w", offset: 0 },
    end: { text: "L1w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><pre><code>C0w</code></pre><ul><li>L1w</li></ul></li><li>Nw</li></ul>",
    caret: "text:C0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><pre><code>kC0w</code></pre><ul><li>L1w</li></ul></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set CB",
    stored:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre><br></li><li>Nw</li></ul>",
    start: { text: "C0w", offset: 0 },
    end: { text: "C0w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><pre><code>C0w</code></pre><br /></li><li>Nw</li></ul>",
    caret: "text:C0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><pre><code>kC0w</code></pre><br /></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set RQ",
    stored:
      "<ul><li>Pw</li><li><hr><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    start: { text: "Q1w", offset: 0 },
    end: { text: "Q1w", offset: 3 },
    write:
      "<ul><li>Pw</li><li><hr /></li></ul><hr /><ul><li><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:Q1w@0",
    typed:
      "<ul><li>Pw</li><li><hr /></li></ul><hr /><ul><li><blockquote><p>kQ1w</p></blockquote></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set RL",
    stored: "<ul><li>Pw</li><li><hr><ul><li>L1w</li></ul></li><li>Nw</li></ul>",
    start: { text: "L1w", offset: 0 },
    end: { text: "L1w", offset: 3 },
    write:
      "<ul><li>Pw</li><li><hr /></li></ul><hr /><ul><li><ul><li>L1w</li></ul></li><li>Nw</li></ul>",
    caret: "text:L1w@0",
    typed:
      "<ul><li>Pw</li><li><hr /></li></ul><hr /><ul><li><ul><li>kL1w</li></ul></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set BQ",
    stored:
      "<ul><li>Pw</li><li><br><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    start: { text: "Q1w", offset: 0 },
    end: { text: "Q1w", offset: 3 },
    write:
      "<ul><li>Pw</li><li><br /></li></ul><hr /><ul><li><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:Q1w@0",
    typed:
      "<ul><li>Pw</li><li><br /></li></ul><hr /><ul><li><blockquote><p>kQ1w</p></blockquote></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set QTQ",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote>T1w<blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    start: { text: "Q0w", offset: 0 },
    end: { text: "Q2w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>Q0w</p></blockquote>T1w<blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:Q0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>kQ0w</p></blockquote>T1w<blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set QBR",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><br><hr></li><li>Nw</li></ul>",
    start: { text: "Q0w", offset: 0 },
    end: { text: "Q0w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>Q0w</p></blockquote><br /><hr /></li><li>Nw</li></ul>",
    caret: "text:Q0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>kQ0w</p></blockquote><br /><hr /></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set TQQ",
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    start: { text: "T0w", offset: 0 },
    end: { text: "Q2w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li>T0w<blockquote><p>Q1w</p></blockquote><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:T0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li>kT0w<blockquote><p>Q1w</p></blockquote><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set TRQ",
    stored:
      "<ul><li>Pw</li><li>T0w<hr><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    start: { text: "T0w", offset: 0 },
    end: { text: "Q2w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li>T0w<hr /><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:T0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li>kT0w<hr /><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set TQL",
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote><ul><li>L2w</li></ul></li><li>Nw</li></ul>",
    start: { text: "T0w", offset: 0 },
    end: { text: "L2w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li>T0w<blockquote><p>Q1w</p></blockquote><ul><li>L2w</li></ul></li><li>Nw</li></ul>",
    caret: "text:T0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li>kT0w<blockquote><p>Q1w</p></blockquote><ul><li>L2w</li></ul></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set r-Q",
    stored: "<p>Pw</p><blockquote><p>Q0w</p></blockquote><p>Nw</p>",
    start: { text: "Q0w", offset: 0 },
    end: { text: "Q0w", offset: 3 },
    write: "<p>Pw</p><hr /><blockquote><p>Q0w</p></blockquote><p>Nw</p>",
    caret: "text:Q0w@0",
    typed: "<p>Pw</p><hr /><blockquote><p>kQ0w</p></blockquote><p>Nw</p>",
    controls: [],
  },
  {
    name: "toolbar set r-H",
    stored: "<p>Pw</p><h3>H0w</h3><p>Nw</p>",
    start: { text: "H0w", offset: 0 },
    end: { text: "H0w", offset: 3 },
    write: "<p>Pw</p><hr /><h3>H0w</h3><p>Nw</p>",
    caret: "text:H0w@0",
    typed: "<p>Pw</p><hr /><h3>kH0w</h3><p>Nw</p>",
    controls: [],
  },
  {
    name: "toolbar set r-C",
    stored: "<p>Pw</p><pre><code>C0w</code></pre><p>Nw</p>",
    start: { text: "C0w", offset: 0 },
    end: { text: "C0w", offset: 3 },
    write: "<p>Pw</p><hr /><pre><code>C0w</code></pre><p>Nw</p>",
    caret: "text:C0w@0",
    typed: "<p>Pw</p><hr /><pre><code>kC0w</code></pre><p>Nw</p>",
    controls: [],
  },
  {
    name: "toolbar set r-Qpr",
    stored: "<p>Pw</p><blockquote><p>X1w</p><hr></blockquote><p>Nw</p>",
    start: { text: "X1w", offset: 0 },
    end: { text: "X1w", offset: 3 },
    write: "<p>Pw</p><hr /><blockquote><p>X1w</p><hr /></blockquote><p>Nw</p>",
    caret: "text:X1w@0",
    typed: "<p>Pw</p><hr /><blockquote><p>kX1w</p><hr /></blockquote><p>Nw</p>",
    controls: [],
  },
  {
    name: "toolbar set r-QQ2",
    stored:
      "<p>Pw</p><blockquote><blockquote><p>X1w</p></blockquote></blockquote><p>Nw</p>",
    start: { text: "X1w", offset: 0 },
    end: { text: "X1w", offset: 3 },
    write:
      "<p>Pw</p><hr /><blockquote><blockquote><p>X1w</p></blockquote></blockquote><p>Nw</p>",
    caret: "text:X1w@0",
    typed:
      "<p>Pw</p><hr /><blockquote><blockquote><p>kX1w</p></blockquote></blockquote><p>Nw</p>",
    controls: [],
  },
  {
    name: "toolbar set r-QxLy",
    stored:
      "<p>Pw</p><blockquote>X0w<ul><li>X1w</li></ul>X2w</blockquote><p>Nw</p>",
    start: { text: "X0w", offset: 0 },
    end: { text: "X2w", offset: 3 },
    write:
      "<p>Pw</p><hr /><blockquote>X0w<ul><li>X1w</li></ul>X2w</blockquote><p>Nw</p>",
    caret: "text:X0w@0",
    typed:
      "<p>Pw</p><hr /><blockquote>kX0w<ul><li>X1w</li></ul>X2w</blockquote><p>Nw</p>",
    controls: [],
  },
  {
    name: "toolbar set Qpr",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><hr></blockquote></li><li>Nw</li></ul>",
    start: { text: "X1w", offset: 0 },
    end: { text: "X1w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>X1w</p><hr /></blockquote></li><li>Nw</li></ul>",
    caret: "text:X1w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>kX1w</p><hr /></blockquote></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set QQ2",
    stored:
      "<ul><li>Pw</li><li><blockquote><blockquote><p>X1w</p></blockquote></blockquote></li><li>Nw</li></ul>",
    start: { text: "X1w", offset: 0 },
    end: { text: "X1w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><blockquote><p>X1w</p></blockquote></blockquote></li><li>Nw</li></ul>",
    caret: "text:X1w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><blockquote><p>kX1w</p></blockquote></blockquote></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set QxLy",
    stored:
      "<ul><li>Pw</li><li><blockquote>X0w<ul><li>X1w</li></ul>X2w</blockquote></li><li>Nw</li></ul>",
    start: { text: "X0w", offset: 0 },
    end: { text: "X2w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote>X0w<ul><li>X1w</li></ul>X2w</blockquote></li><li>Nw</li></ul>",
    caret: "text:X0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li><blockquote>kX0w<ul><li>X1w</li></ul>X2w</blockquote></li><li>Nw</li></ul>",
    controls: [],
  },
  {
    name: "toolbar set TL",
    stored: "<ul><li>Pw</li><li>T0w<ul><li>L1w</li></ul></li><li>Nw</li></ul>",
    start: { text: "T0w", offset: 0 },
    end: { text: "L1w", offset: 3 },
    write:
      "<ul><li>Pw</li></ul><hr /><ul><li>T0w<ul><li>L1w</li></ul></li><li>Nw</li></ul>",
    caret: "text:T0w@0",
    typed:
      "<ul><li>Pw</li></ul><hr /><ul><li>kT0w<ul><li>L1w</li></ul></li><li>Nw</li></ul>",
    controls: [],
  },
];
