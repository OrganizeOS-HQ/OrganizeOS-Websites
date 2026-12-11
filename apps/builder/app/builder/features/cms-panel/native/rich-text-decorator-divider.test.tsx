// R2, Task 6: Divider splits up to the root at the caret (T2, F6), with
// U4 (the end of the content's last block that is not a root paragraph),
// U5 (an empty block) and U6 (an ordered list counts from 1 again). The
// cells are Task 2 Step 5's, measured at `<base>`; a cell `<base>` already
// meets is titled a control. Task 6b (U13): Divider over a range acts as at
// a collapsed caret at the range's start, in both directions. Every cell goes through `expectEdit`: the
// write, one onChange, undo, redo, no console error, each step under
// 2,000 ms and the fixed point.
import { describe, expect, test } from "vitest";
import { act } from "react-dom/test-utils";
import { userEvent } from "@vitest/browser/context";
import { $getRoot, $isElementNode, type LexicalNode } from "lexical";
import {
  DIVIDER_RANGE_CELLS,
  rangeBetween,
} from "./rich-text-decorator-cells-divider-range";
import {
  at,
  beside,
  button,
  caretKey,
  clickItemCorner,
  expectEdit,
  IMG,
  keys,
  nodeAfter,
  type Step,
  then,
} from "./rich-text-line-test-kit";
import { editable, editorOf, settle } from "./rich-text-test-harness";

const A = (text: string) => `<a href="https://example.org/a">${text}</a>`;
const LI = (middle: string) =>
  `<ul><li>Pw</li><li>${middle}</li><li>Nw</li></ul>`;

/** A real click in the `nth` empty element matching `selector`. */
const clickEmpty =
  (selector: string, nth = 0): Step =>
  async () => {
    const target = editable()!.querySelectorAll<HTMLElement>(selector)[nth];
    expect(target, `an empty ${selector}`).toBeDefined();
    await userEvent.click(target);
    await settle();
  };

const $all = (type: string) => {
  const found: LexicalNode[] = [];
  const walk = (node: LexicalNode) => {
    if (node.getType() === type) {
      found.push(node);
    }
    if ($isElementNode(node)) {
      node.getChildren().forEach(walk);
    }
  };
  walk($getRoot());
  return found;
};

/** A real click on the field, then an element point on the `nth` `type`. */
const onByCode =
  (type: string, offset: number, nth = 0): Step =>
  async () => {
    await userEvent.click(editable()!);
    await settle();
    await act(async () => {
      editorOf()!.update(() => {
        const found = $all(type)[nth];
        if ($isElementNode(found)) {
          found.select(offset, offset);
        }
      });
    });
    await settle();
  };

/** The place's own check: the caret it left, as measured at `<base>`. */
const expectCaret =
  (caret: string): Step =>
  async () => {
    expect(caretKey(), "the caret the place left").toBe(caret);
  };

type Cell = {
  container: string;
  stored: string;
  /** The place, as Task 2 Step 5 named it. */
  how: string;
  place: Step;
  placed: string;
  write: string;
  caret: string;
  /** "control" where `<base>` writes this; otherwise the rule that gives it. */
  by: "control" | "T2" | "U4" | "U5" | "T2, T70.5" | "T2, T70.9" | "T2, T86.2";
  fixedPoint?: boolean;
};

const click = (word: string, offset: number): [string, Step] => [
  `${word}@${offset}`,
  at(word, offset),
];

const cell = (
  container: string,
  stored: string,
  [how, place]: [string, Step],
  placed: string,
  write: string,
  caret: string,
  by: Cell["by"],
  fixedPoint?: boolean
): Cell => ({
  container,
  stored,
  how,
  place,
  placed,
  write,
  caret,
  by,
  fixedPoint,
});

const ROOT = "<p>T0w</p><p>T1w</p>";
const H2 = "<h2>H0w</h2><p>T1w</p>";
const CODE = "<pre><code>C0w</code></pre><p>T1w</p>";
const QP = "<blockquote><p>Q0a</p><p>Q0b</p></blockquote><p>T1w</p>";
const QT = "<blockquote>Q0w</blockquote><p>T1w</p>";
const UL = "<ul><li>Pw</li><li>Mw</li><li>Nw</li></ul>";
const OL = "<ol><li>Pw</li><li>Mw</li><li>Nw</li></ol>";
const OL4 = "<ol><li>Pw</li><li>Mw</li><li>Ow</li><li>Nw</li></ol><p>T1w</p>";
const NEST = "<ul><li>Aw<ul><li>Bw</li><li>Cw</li></ul></li><li>Dw</li></ul>";
const QBR = LI("<blockquote><p>Q0w</p></blockquote><br><hr>");
const QTR = LI("<blockquote><p>Q0w</p></blockquote>T1w<hr>");
const CR_D2 =
  "<ul><li>Aw<ul><li>Pw</li><li><pre><code>C0w</code></pre><hr></li><li>Nw</li></ul></li></ul>";
const QR = LI("<blockquote><p>Q0w</p></blockquote><hr>");
const TR = LI("T0w<hr>");
const RT = LI("<hr>T1w");
const TRT = LI("T0w<hr>T2w");
const RR = LI("<hr><hr>");
const XQ = "<blockquote>X0w<hr>X2w</blockquote>";
const NESTED_TRT =
  "<ul><li>Aw<ul><li>T0w<hr>T2w</li></ul></li><li>Dw</li></ul>";

const byCode = (type: string, offset: number, nth = 0): [string, Step] => [
  `${type}${nth === 0 ? "" : ` ${nth}`}@${offset} by code`,
  onByCode(type, offset, nth),
];
const empty = (selector: string, nth = 0): [string, Step] => [
  `the empty ${selector}`,
  clickEmpty(selector, nth),
];

const CELLS: Cell[] = [
  // root paragraphs
  cell(
    "root paragraphs",
    ROOT,
    click("T0w", 0),
    "text:T0w@0",
    "<hr /><p>T0w</p><p>T1w</p>",
    "text:T0w@0",
    "T2"
  ),
  cell(
    "root paragraphs",
    ROOT,
    click("T0w", 1),
    "text:T0w@1",
    "<p>T</p><hr /><p>0w</p><p>T1w</p>",
    "text:0w@0",
    "control"
  ),
  cell(
    "root paragraphs",
    ROOT,
    click("T0w", 3),
    "text:T0w@3",
    "<p>T0w</p><hr /><p></p><p>T1w</p>",
    "element:paragraph@0",
    "control"
  ),
  cell(
    "root paragraphs",
    ROOT,
    click("T1w", 0),
    "text:T1w@0",
    "<p>T0w</p><hr /><p>T1w</p>",
    "text:T1w@0",
    "T2"
  ),
  cell(
    "root paragraphs",
    ROOT,
    click("T1w", 3),
    "text:T1w@3",
    "<p>T0w</p><p>T1w</p><hr /><p></p>",
    "element:paragraph@0",
    "control"
  ),
  // headings
  cell(
    "heading first (h2)",
    H2,
    click("H0w", 0),
    "text:H0w@0",
    "<hr /><h2>H0w</h2><p>T1w</p>",
    "text:H0w@0",
    "T2"
  ),
  cell(
    "heading first (h2)",
    H2,
    click("H0w", 1),
    "text:H0w@1",
    "<h2>H</h2><hr /><h2>0w</h2><p>T1w</p>",
    "text:0w@0",
    "control"
  ),
  cell(
    "heading first (h2)",
    H2,
    click("H0w", 3),
    "text:H0w@3",
    "<h2>H0w</h2><hr /><p>T1w</p>",
    "text:T1w@0",
    "T2"
  ),
  cell(
    "heading last (h3)",
    "<p>T0w</p><h3>H1w</h3>",
    click("H1w", 3),
    "text:H1w@3",
    "<p>T0w</p><h3>H1w</h3><hr /><p></p>",
    "element:paragraph@0",
    "U4"
  ),
  cell(
    "heading last (h4)",
    "<p>T0w</p><h4>H1w</h4>",
    click("H1w", 1),
    "text:H1w@1",
    "<p>T0w</p><h4>H</h4><hr /><h4>1w</h4>",
    "text:1w@0",
    "control"
  ),
  // code
  cell(
    "code first",
    CODE,
    click("C0w", 0),
    "text:C0w@0",
    "<hr /><pre><code>C0w</code></pre><p>T1w</p>",
    "text:C0w@0",
    "T2"
  ),
  cell(
    "code first",
    CODE,
    click("C0w", 1),
    "text:C0w@1",
    "<pre><code>C</code></pre><hr /><pre><code>0w</code></pre><p>T1w</p>",
    "text:0w@0",
    "control"
  ),
  cell(
    "code first",
    CODE,
    click("C0w", 3),
    "text:C0w@3",
    "<pre><code>C0w</code></pre><hr /><p>T1w</p>",
    "text:T1w@0",
    "T2"
  ),
  cell(
    "code last",
    "<p>T0w</p><pre><code>C1w</code></pre>",
    click("C1w", 1),
    "text:C1w@1",
    "<p>T0w</p><pre><code>C</code></pre><hr /><pre><code>1w</code></pre>",
    "text:1w@0",
    "control"
  ),
  cell(
    "code last",
    "<p>T0w</p><pre><code>C1w</code></pre>",
    click("C1w", 3),
    "text:C1w@3",
    "<p>T0w</p><pre><code>C1w</code></pre><hr /><p></p>",
    "element:paragraph@0",
    "U4"
  ),
  // quotes
  cell(
    "quote of paragraphs",
    QP,
    click("Q0a", 0),
    "text:Q0a@0",
    "<hr /><blockquote><p>Q0a</p><p>Q0b</p></blockquote><p>T1w</p>",
    "text:Q0a@0",
    "T2"
  ),
  cell(
    "quote of paragraphs",
    QP,
    click("Q0a", 1),
    "text:Q0a@1",
    "<blockquote><p>Q</p></blockquote><hr /><blockquote><p>0a</p><p>Q0b</p></blockquote><p>T1w</p>",
    "text:0a@0",
    "control"
  ),
  cell(
    "quote of paragraphs",
    QP,
    click("Q0a", 3),
    "text:Q0a@3",
    "<blockquote><p>Q0a</p></blockquote><hr /><blockquote><p>Q0b</p></blockquote><p>T1w</p>",
    "text:Q0b@0",
    "T2"
  ),
  cell(
    "quote of paragraphs",
    QP,
    click("Q0b", 0),
    "text:Q0b@0",
    "<blockquote><p>Q0a</p></blockquote><hr /><blockquote><p>Q0b</p></blockquote><p>T1w</p>",
    "text:Q0b@0",
    "T2"
  ),
  cell(
    "quote of paragraphs",
    QP,
    click("Q0b", 3),
    "text:Q0b@3",
    "<blockquote><p>Q0a</p><p>Q0b</p></blockquote><hr /><p>T1w</p>",
    "text:T1w@0",
    "T2"
  ),
  cell(
    "quote last",
    "<p>T0w</p><blockquote><p>Q1w</p></blockquote>",
    click("Q1w", 1),
    "text:Q1w@1",
    "<p>T0w</p><blockquote><p>Q</p></blockquote><hr /><blockquote><p>1w</p></blockquote>",
    "text:1w@0",
    "control"
  ),
  cell(
    "quote last",
    "<p>T0w</p><blockquote><p>Q1w</p></blockquote>",
    click("Q1w", 3),
    "text:Q1w@3",
    "<p>T0w</p><blockquote><p>Q1w</p></blockquote><hr /><p></p>",
    "element:paragraph@0",
    "U4"
  ),
  cell(
    "quote of text",
    QT,
    click("Q0w", 0),
    "text:Q0w@0",
    "<hr /><blockquote>Q0w</blockquote><p>T1w</p>",
    "text:Q0w@0",
    "T2"
  ),
  cell(
    "quote of text",
    QT,
    click("Q0w", 1),
    "text:Q0w@1",
    "<blockquote>Q</blockquote><hr /><blockquote>0w</blockquote><p>T1w</p>",
    "text:0w@0",
    "control"
  ),
  cell(
    "quote of text",
    QT,
    click("Q0w", 3),
    "text:Q0w@3",
    "<blockquote>Q0w</blockquote><hr /><p>T1w</p>",
    "text:T1w@0",
    "T2"
  ),
  // lists
  cell(
    "bulleted list",
    UL,
    click("Pw", 0),
    "text:Pw@0",
    "<hr /><ul><li>Pw</li><li>Mw</li><li>Nw</li></ul>",
    "text:Pw@0",
    "T2"
  ),
  cell(
    "bulleted list",
    UL,
    click("Pw", 2),
    "text:Pw@2",
    "<ul><li>Pw</li></ul><hr /><ul><li>Mw</li><li>Nw</li></ul>",
    "text:Mw@0",
    "T2, T86.2"
  ),
  cell(
    "bulleted list",
    UL,
    click("Mw", 0),
    "text:Mw@0",
    "<ul><li>Pw</li></ul><hr /><ul><li>Mw</li><li>Nw</li></ul>",
    "text:Mw@0",
    "T2"
  ),
  cell(
    "bulleted list",
    UL,
    click("Mw", 1),
    "text:Mw@1",
    "<ul><li>Pw</li><li>M</li></ul><hr /><ul><li>w</li><li>Nw</li></ul>",
    "text:w@0",
    "control"
  ),
  cell(
    "bulleted list",
    UL,
    click("Mw", 2),
    "text:Mw@2",
    "<ul><li>Pw</li><li>Mw</li></ul><hr /><ul><li>Nw</li></ul>",
    "text:Nw@0",
    "T2"
  ),
  cell(
    "bulleted list",
    UL,
    click("Nw", 0),
    "text:Nw@0",
    "<ul><li>Pw</li><li>Mw</li></ul><hr /><ul><li>Nw</li></ul>",
    "text:Nw@0",
    "T2"
  ),
  cell(
    "bulleted list",
    UL,
    click("Nw", 2),
    "text:Nw@2",
    "<ul><li>Pw</li><li>Mw</li><li>Nw</li></ul><hr /><p></p>",
    "element:paragraph@0",
    "U4"
  ),
  cell(
    "list then paragraph",
    "<ul><li>Pw</li><li>Nw</li></ul><p>T1w</p>",
    click("Nw", 2),
    "text:Nw@2",
    "<ul><li>Pw</li><li>Nw</li></ul><hr /><p>T1w</p>",
    "text:T1w@0",
    "T2"
  ),
  cell(
    "numbered list",
    OL,
    click("Pw", 2),
    "text:Pw@2",
    "<ol><li>Pw</li></ol><hr /><ol><li>Mw</li><li>Nw</li></ol>",
    "text:Mw@0",
    "T2, T86.2"
  ),
  cell(
    "numbered list",
    OL,
    click("Mw", 1),
    "text:Mw@1",
    "<ol><li>Pw</li><li>M</li></ol><hr /><ol><li>w</li><li>Nw</li></ol>",
    "text:w@0",
    "control"
  ),
  cell(
    "numbered list",
    OL,
    click("Mw", 2),
    "text:Mw@2",
    "<ol><li>Pw</li><li>Mw</li></ol><hr /><ol><li>Nw</li></ol>",
    "text:Nw@0",
    "T2"
  ),
  cell(
    "numbered list",
    OL,
    click("Nw", 2),
    "text:Nw@2",
    "<ol><li>Pw</li><li>Mw</li><li>Nw</li></ol><hr /><p></p>",
    "element:paragraph@0",
    "U4"
  ),
  cell(
    "numbered list of four",
    OL4,
    click("Mw", 1),
    "text:Mw@1",
    "<ol><li>Pw</li><li>M</li></ol><hr /><ol><li>w</li><li>Ow</li><li>Nw</li></ol><p>T1w</p>",
    "text:w@0",
    "control"
  ),
  cell(
    "numbered list of four",
    OL4,
    click("Mw", 2),
    "text:Mw@2",
    "<ol><li>Pw</li><li>Mw</li></ol><hr /><ol><li>Ow</li><li>Nw</li></ol><p>T1w</p>",
    "text:Ow@0",
    "T2"
  ),
  // a nested item
  cell(
    "nested item",
    NEST,
    click("Aw", 0),
    "text:Aw@0",
    "<hr /><ul><li>Aw<ul><li>Bw</li><li>Cw</li></ul></li><li>Dw</li></ul>",
    "text:Aw@0",
    "T2"
  ),
  cell(
    "nested item",
    NEST,
    click("Aw", 1),
    "text:Aw@1",
    "<ul><li>A</li></ul><hr /><ul><li>w<ul><li>Bw</li><li>Cw</li></ul></li><li>Dw</li></ul>",
    "text:w@0",
    "control"
  ),
  cell(
    "nested item",
    NEST,
    click("Aw", 2),
    "text:Aw@2",
    "<ul><li>Aw</li></ul><hr /><ul><li><ul><li>Bw</li><li>Cw</li></ul></li><li>Dw</li></ul>",
    "text:Bw@0",
    "T2, T86.2"
  ),
  cell(
    "nested item",
    NEST,
    click("Bw", 0),
    "text:Bw@0",
    "<ul><li>Aw</li></ul><hr /><ul><li><ul><li>Bw</li><li>Cw</li></ul></li><li>Dw</li></ul>",
    "text:Bw@0",
    "T2"
  ),
  cell(
    "nested item",
    NEST,
    click("Bw", 1),
    "text:Bw@1",
    "<ul><li>Aw<ul><li>B</li></ul></li></ul><hr /><ul><li><ul><li>w</li><li>Cw</li></ul></li><li>Dw</li></ul>",
    "text:w@0",
    "control"
  ),
  cell(
    "nested item",
    NEST,
    click("Bw", 2),
    "text:Bw@2",
    "<ul><li>Aw<ul><li>Bw</li></ul></li></ul><hr /><ul><li><ul><li>Cw</li></ul></li><li>Dw</li></ul>",
    "text:Cw@0",
    "T2, T86.2"
  ),
  cell(
    "nested item",
    NEST,
    click("Cw", 2),
    "text:Cw@2",
    "<ul><li>Aw<ul><li>Bw</li><li>Cw</li></ul></li></ul><hr /><ul><li>Dw</li></ul>",
    "text:Dw@0",
    "T2"
  ),
  // empty blocks
  cell(
    "empty paragraph",
    "<p>T0w</p><p></p><p>T2w</p>",
    empty("p", 1),
    "element:paragraph@0",
    "<p>T0w</p><p></p><hr /><p>T2w</p>",
    "text:T2w@0",
    "U5"
  ),
  // the editor holds `<p></p><hr /><p></p>`; a value with no text is
  // handed out empty (P4, U10)
  cell(
    "empty paragraph alone",
    "<p></p>",
    empty("p", 0),
    "element:paragraph@0",
    "",
    "element:paragraph@0",
    "control",
    false
  ),
  cell(
    "empty item",
    "<ul><li>Pw</li><li></li><li>Nw</li></ul>",
    empty("li", 1),
    "element:listitem@0",
    "<ul><li>Pw</li><li></li></ul><hr /><ul><li>Nw</li></ul>",
    "text:Nw@0",
    "U5"
  ),
  cell(
    "empty heading",
    "<p>T0w</p><h2></h2><p>T2w</p>",
    empty("h2", 0),
    "element:heading@0",
    "<p>T0w</p><h2></h2><hr /><p>T2w</p>",
    "text:T2w@0",
    "U5"
  ),
  cell(
    "empty quote paragraph",
    "<p>T0w</p><blockquote><p></p></blockquote><p>T2w</p>",
    empty("blockquote", 0),
    "element:paragraph@0",
    "<p>T0w</p><blockquote></blockquote><hr /><p>T2w</p>",
    "text:T2w@0",
    "U5"
  ),
  // links at a block's edge
  cell(
    "link at a paragraph's start",
    `<p>${A("Lw")}T1w</p><p>T2w</p>`,
    click("Lw", 0),
    "text:Lw@0",
    "<hr /><p><a>Lw</a>T1w</p><p>T2w</p>",
    "text:Lw@0",
    "T2"
  ),
  cell(
    "link at a paragraph's start",
    `<p>${A("Lw")}T1w</p><p>T2w</p>`,
    click("Lw", 1),
    "text:Lw@1",
    "<p><a>L</a></p><hr /><p><a>w</a>T1w</p><p>T2w</p>",
    "text:w@0",
    "control"
  ),
  cell(
    "link at a paragraph's end",
    `<p>T0w${A("Lw")}</p><p>T2w</p>`,
    click("Lw", 1),
    "text:Lw@1",
    "<p>T0w<a>L</a></p><hr /><p><a>w</a></p><p>T2w</p>",
    "text:w@0",
    "control"
  ),
  cell(
    "link at a paragraph's end",
    `<p>T0w${A("Lw")}</p><p>T2w</p>`,
    click("Lw", 2),
    "text:Lw@2",
    "<p>T0w<a>Lw</a></p><hr /><p></p><p>T2w</p>",
    "element:paragraph@0",
    "T2"
  ),
  cell(
    "link at an item's end",
    `<ul><li>Pw${A("Lw")}</li><li>Nw</li></ul>`,
    click("Lw", 2),
    "text:Lw@2",
    "<ul><li>Pw<a>Lw</a></li></ul><hr /><ul><li>Nw</li></ul>",
    "text:Nw@0",
    "T2"
  ),
  cell(
    "link at an item's start",
    `<ul><li>Pw</li><li>${A("Lw")}Nw</li></ul>`,
    click("Lw", 0),
    "text:Lw@0",
    "<ul><li>Pw</li></ul><hr /><ul><li><a>Lw</a>Nw</li></ul>",
    "text:Lw@0",
    "T2"
  ),
  cell(
    "link at a heading's end",
    `<h2>H0w${A("Lw")}</h2><p>T1w</p>`,
    click("Lw", 2),
    "text:Lw@2",
    "<h2>H0w<a>Lw</a></h2><hr /><p>T1w</p>",
    "text:T1w@0",
    "T2"
  ),
  // a root rule
  cell(
    "root rule between paragraphs",
    "<p>T0w</p><hr><p>T2w</p>",
    click("T0w", 3),
    "text:T0w@3",
    "<p>T0w</p><hr /><p></p><hr /><p>T2w</p>",
    "element:paragraph@0",
    "control"
  ),
  cell(
    "root rule between paragraphs",
    "<p>T0w</p><hr><p>T2w</p>",
    click("T2w", 0),
    "text:T2w@0",
    "<p>T0w</p><hr /><hr /><p>T2w</p>",
    "text:T2w@0",
    "T2"
  ),
  // the cells earlier rulings left for R2
  cell(
    "lined QBR",
    QBR,
    click("Nw", 0),
    "text:Nw@0",
    "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><br /><hr /></li></ul><hr /><ul><li>Nw</li></ul>",
    "text:Nw@0",
    "T2, T70.5"
  ),
  cell(
    "lined QBR",
    QBR,
    click("Pw", 2),
    "text:Pw@2",
    "<ul><li>Pw</li></ul><hr /><ul><li><blockquote><p>Q0w</p></blockquote><br /><hr /></li><li>Nw</li></ul>",
    "text:Q0w@0",
    "T2, T86.2"
  ),
  cell(
    "lined QTR",
    QTR,
    click("Nw", 0),
    "text:Nw@0",
    "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote>T1w<hr /></li></ul><hr /><ul><li>Nw</li></ul>",
    "text:Nw@0",
    "T2, T70.5"
  ),
  cell(
    "lined QTR",
    QTR,
    click("T1w", 3),
    "text:T1w@3",
    "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote>T1w</li></ul><hr /><ul><li><hr /></li><li>Nw</li></ul>",
    "element:listitem@0",
    "control"
  ),
  cell(
    "lined QTR",
    QTR,
    click("T1w", 0),
    "text:T1w@0",
    "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote></li></ul><hr /><ul><li>T1w<hr /></li><li>Nw</li></ul>",
    "text:T1w@0",
    "control"
  ),
  cell(
    "lined CR d2",
    CR_D2,
    click("Nw", 0),
    "text:Nw@0",
    "<ul><li>Aw<ul><li>Pw</li><li><pre><code>C0w</code></pre><hr /></li></ul></li></ul><hr /><ul><li><ul><li>Nw</li></ul></li></ul>",
    "text:Nw@0",
    "T2, T70.5"
  ),
  cell(
    "lined QR",
    QR,
    byCode("listitem", 2, 1),
    "element:listitem@2",
    "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr /></li></ul><hr /><ul><li>Nw</li></ul>",
    "text:Nw@0",
    "T2, T70.9"
  ),
  cell(
    "lined QR",
    QR,
    click("Q0w", 3),
    "text:Q0w@3",
    "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote></li></ul><hr /><ul><li><hr /></li><li>Nw</li></ul>",
    "element:listitem@0",
    "control"
  ),
  cell(
    "lined TR",
    TR,
    click("T0w", 0),
    "text:T0w@0",
    "<ul><li>Pw</li></ul><hr /><ul><li>T0w<hr /></li><li>Nw</li></ul>",
    "text:T0w@0",
    "T2"
  ),
  cell(
    "lined TR",
    TR,
    click("T0w", 1),
    "text:T0w@1",
    "<ul><li>Pw</li><li>T</li></ul><hr /><ul><li>0w<hr /></li><li>Nw</li></ul>",
    "text:0w@0",
    "control"
  ),
  cell(
    "lined TR",
    TR,
    click("T0w", 3),
    "text:T0w@3",
    "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li><hr /></li><li>Nw</li></ul>",
    "element:listitem@0",
    "control"
  ),
  cell(
    "lined TR",
    TR,
    byCode("listitem", 2, 1),
    "element:listitem@2",
    "<ul><li>Pw</li><li>T0w<hr /></li></ul><hr /><ul><li>Nw</li></ul>",
    "text:Nw@0",
    "U5"
  ),
  cell(
    "lined RT",
    RT,
    byCode("listitem", 0, 1),
    "element:listitem@0",
    "<ul><li>Pw</li></ul><hr /><ul><li><hr />T1w</li><li>Nw</li></ul>",
    "element:listitem@0",
    "U5"
  ),
  cell(
    "lined RT",
    RT,
    click("T1w", 0),
    "text:T1w@0",
    "<ul><li>Pw</li><li><hr /></li></ul><hr /><ul><li>T1w</li><li>Nw</li></ul>",
    "text:T1w@0",
    "control"
  ),
  cell(
    "lined RT",
    RT,
    click("T1w", 3),
    "text:T1w@3",
    "<ul><li>Pw</li><li><hr />T1w</li></ul><hr /><ul><li>Nw</li></ul>",
    "text:Nw@0",
    "T2"
  ),
  cell(
    "lined TRT",
    TRT,
    click("T0w", 3),
    "text:T0w@3",
    "<ul><li>Pw</li><li>T0w</li></ul><hr /><ul><li><hr />T2w</li><li>Nw</li></ul>",
    "element:listitem@0",
    "control"
  ),
  cell(
    "lined TRT",
    TRT,
    click("T2w", 0),
    "text:T2w@0",
    "<ul><li>Pw</li><li>T0w<hr /></li></ul><hr /><ul><li>T2w</li><li>Nw</li></ul>",
    "text:T2w@0",
    "control"
  ),
  cell(
    "lined TRT",
    TRT,
    click("T2w", 1),
    "text:T2w@1",
    "<ul><li>Pw</li><li>T0w<hr />T</li></ul><hr /><ul><li>2w</li><li>Nw</li></ul>",
    "text:2w@0",
    "control"
  ),
  cell(
    "lined RR",
    RR,
    byCode("listitem", 0, 1),
    "element:listitem@0",
    "<ul><li>Pw</li></ul><hr /><ul><li><hr /><hr /></li><li>Nw</li></ul>",
    "element:listitem@0",
    "U5"
  ),
  cell(
    "lined RR",
    RR,
    byCode("listitem", 1, 1),
    "element:listitem@1",
    "<ul><li>Pw</li><li><hr /></li></ul><hr /><ul><li><hr /></li><li>Nw</li></ul>",
    "element:listitem@0",
    "control"
  ),
  cell(
    "lined RR",
    RR,
    byCode("listitem", 2, 1),
    "element:listitem@2",
    "<ul><li>Pw</li><li><hr /><hr /></li></ul><hr /><ul><li>Nw</li></ul>",
    "text:Nw@0",
    "U5"
  ),
  cell(
    "lined quote",
    XQ,
    click("X0w", 3),
    "text:X0w@3",
    "<blockquote>X0w</blockquote><hr /><blockquote><hr />X2w</blockquote>",
    "element:quote@0",
    "control"
  ),
  cell(
    "lined quote",
    XQ,
    click("X2w", 0),
    "text:X2w@0",
    "<blockquote>X0w<hr /></blockquote><hr /><blockquote>X2w</blockquote>",
    "text:X2w@0",
    "control"
  ),
  cell(
    "lined quote",
    XQ,
    click("X2w", 1),
    "text:X2w@1",
    "<blockquote>X0w<hr />X</blockquote><hr /><blockquote>2w</blockquote>",
    "text:2w@0",
    "control"
  ),
  cell(
    "lined quote",
    XQ,
    byCode("quote", 1),
    "text:X0w@3",
    "<blockquote>X0w</blockquote><hr /><blockquote><hr />X2w</blockquote>",
    "element:quote@0",
    "control"
  ),
  cell(
    "lined item last in content",
    "<ul><li>Pw</li><li>T0w<hr>T2w</li></ul>",
    click("T2w", 3),
    "text:T2w@3",
    "<ul><li>Pw</li><li>T0w<hr />T2w</li></ul><hr /><p></p>",
    "element:paragraph@0",
    "U4"
  ),
  cell(
    "lined nested item",
    NESTED_TRT,
    click("T0w", 3),
    "text:T0w@3",
    "<ul><li>Aw<ul><li>T0w</li></ul></li></ul><hr /><ul><li><ul><li><hr />T2w</li></ul></li><li>Dw</li></ul>",
    "element:listitem@0",
    "control"
  ),
  cell(
    "lined nested item",
    NESTED_TRT,
    click("T2w", 0),
    "text:T2w@0",
    "<ul><li>Aw<ul><li>T0w<hr /></li></ul></li></ul><hr /><ul><li><ul><li>T2w</li></ul></li><li>Dw</li></ul>",
    "text:T2w@0",
    "control"
  ),
  cell(
    "lined nested item",
    NESTED_TRT,
    click("T2w", 3),
    "text:T2w@3",
    "<ul><li>Aw<ul><li>T0w<hr />T2w</li></ul></li></ul><hr /><ul><li>Dw</li></ul>",
    "text:Dw@0",
    "T2"
  ),
];

describe("T2, F6: Divider splits up to the root at the caret", () => {
  test("control: every cell of Task 2 Step 5 is here once", () => {
    expect(CELLS).toHaveLength(89);
    const ids = CELLS.map((one) => `${one.container} | ${one.how}`);
    expect(new Set(ids).size).toBe(ids.length);
  });

  for (const one of CELLS) {
    const title = `${one.by === "control" ? "control: " : ""}${one.container}, ${one.how}${one.by === "control" ? "" : ` (${one.by})`}`;
    test(title, async () => {
      await expectEdit({
        stored: one.stored,
        place: then(one.place, expectCaret(one.placed)),
        action: button("Divider"),
        write: one.write,
        caret: one.caret,
        fixedPoint: one.fixedPoint,
        source: one.by,
      });
    });
  }
});

// Divider in a quote whose last child is a rule: at the caret after the
// rule (no text place, U1) or with the rule node-selected (its twin caret),
// U1's paragraph is made after the rule in the quote and Divider acts there
// as at a caret in a quote's empty last paragraph (T2, U5): the paragraph
// stays, the rule goes after the split container, and no empty item, quote
// or list copy is left. The twin shapes, with the empty paragraph stored,
// give the same write with no stored rule, but `<base>` drops that empty
// paragraph (U5), so they are not controls; none in this block is.
type RuleEndCell = {
  name: string;
  stored: string;
  place: [string, Step];
  placed: string;
  write: string;
  caret: string;
  typed: string;
  by:
    | "control"
    | "T2, U1, U5"
    | "T2, U1, U4"
    | "T2, U1, U5, U6"
    | "T2, U5"
    | "T2, U1, O5";
};

const QX = (inner: string) => `<blockquote>${inner}</blockquote>`;
const RX = (middle: string) => `<p>Pw</p>${middle}<p>Nw</p>`;
const OLX = (middle: string) =>
  `<ol><li>Pw</li><li>${middle}</li><li>Nw</li></ol>`;
const ruleNode = (word: string): [string, Step] => [
  `the rule selected by ArrowRight from ${word}`,
  nodeAfter(word),
];
const afterRule = (which: { last?: boolean } = {}): [string, Step] => [
  `the caret after the${which.last ? " last" : ""} rule by code`,
  beside("horizontalrule", "after", which),
];
const itemEndClick = (item: number): [string, Step] => [
  `a click at item ${item}'s end`,
  clickItemCorner(item),
];

const RULE_END_CELLS: RuleEndCell[] = [
  {
    name: "a quote in an item",
    stored: LI(QX("<p>X1w</p><hr>")),
    place: itemEndClick(1),
    placed: "element:quote@2",
    write:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><hr /><p></p></blockquote></li></ul><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><hr /><p></p></blockquote></li></ul><hr /><ul><li>kNw</li></ul>",
    by: "T2, U1, U5",
  },
  {
    name: "a quote in an item",
    stored: LI(QX("<p>X1w</p><hr>")),
    place: ruleNode("X1w"),
    placed: "node:horizontalrule",
    write:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><hr /><p></p></blockquote></li></ul><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><hr /><p></p></blockquote></li></ul><hr /><ul><li>kNw</li></ul>",
    by: "T2, U1, U5",
  },
  {
    name: "a quote in an item, twin",
    stored: LI(QX("<p>X1w</p><p></p>")),
    place: empty("blockquote p", 1),
    placed: "element:paragraph@0",
    write:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><p></p></blockquote></li></ul><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><p></p></blockquote></li></ul><hr /><ul><li>kNw</li></ul>",
    by: "T2, U5",
  },
  {
    name: "a root quote",
    stored: RX(QX("<p>X1w</p><hr>")),
    place: ruleNode("X1w"),
    placed: "node:horizontalrule",
    write:
      "<p>Pw</p><blockquote><p>X1w</p><hr /><p></p></blockquote><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed:
      "<p>Pw</p><blockquote><p>X1w</p><hr /><p></p></blockquote><hr /><p>kNw</p>",
    by: "T2, U1, U5",
  },
  {
    name: "a root quote",
    stored: RX(QX("<p>X1w</p><hr>")),
    place: afterRule(),
    placed: "element:quote@2",
    write:
      "<p>Pw</p><blockquote><p>X1w</p><hr /><p></p></blockquote><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed:
      "<p>Pw</p><blockquote><p>X1w</p><hr /><p></p></blockquote><hr /><p>kNw</p>",
    by: "T2, U1, U5",
  },
  {
    name: "a root quote, twin",
    stored: RX(QX("<p>X1w</p><p></p>")),
    place: empty("blockquote p", 1),
    placed: "element:paragraph@0",
    write: "<p>Pw</p><blockquote><p>X1w</p><p></p></blockquote><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed:
      "<p>Pw</p><blockquote><p>X1w</p><p></p></blockquote><hr /><p>kNw</p>",
    by: "T2, U5",
  },
  {
    name: "a heading first in a root quote",
    stored: RX(QX("<h2>X1w</h2><hr>")),
    place: ruleNode("X1w"),
    placed: "node:horizontalrule",
    write:
      "<p>Pw</p><blockquote><h2>X1w</h2><hr /><p></p></blockquote><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed:
      "<p>Pw</p><blockquote><h2>X1w</h2><hr /><p></p></blockquote><hr /><p>kNw</p>",
    by: "T2, U1, U5",
  },
  {
    name: "a code block first in a quote in an item",
    stored: LI(QX("<pre><code>X1w</code></pre><hr>")),
    place: afterRule(),
    placed: "element:quote@2",
    write:
      "<ul><li>Pw</li><li><blockquote><pre><code>X1w</code></pre><hr /><p></p></blockquote></li></ul><hr /><ul><li>Nw</li></ul>",
    caret: "text:Nw@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><pre><code>X1w</code></pre><hr /><p></p></blockquote></li></ul><hr /><ul><li>kNw</li></ul>",
    by: "T2, U1, U5",
  },
  {
    name: "a quote in a quote",
    stored: RX(QX(QX("<p>X1w</p><hr>"))),
    place: ruleNode("X1w"),
    placed: "node:horizontalrule",
    write:
      "<p>Pw</p><blockquote><blockquote><p>X1w</p><hr /><p></p></blockquote></blockquote><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed:
      "<p>Pw</p><blockquote><blockquote><p>X1w</p><hr /><p></p></blockquote></blockquote><hr /><p>kNw</p>",
    by: "T2, U1, U5",
  },
  {
    name: "a quote in an ordered item",
    stored: OLX(QX("<p>X1w</p><hr>")),
    place: ruleNode("X1w"),
    placed: "node:horizontalrule",
    write:
      "<ol><li>Pw</li><li><blockquote><p>X1w</p><hr /><p></p></blockquote></li></ol><hr /><ol><li>Nw</li></ol>",
    caret: "text:Nw@0",
    typed:
      "<ol><li>Pw</li><li><blockquote><p>X1w</p><hr /><p></p></blockquote></li></ol><hr /><ol><li>kNw</li></ol>",
    by: "T2, U1, U5, U6",
  },
  {
    name: "a quote, the content's last block",
    stored: `<p>Pw</p>${QX("<p>X1w</p><hr>")}`,
    place: ruleNode("X1w"),
    placed: "node:horizontalrule",
    write:
      "<p>Pw</p><blockquote><p>X1w</p><hr /><p></p></blockquote><hr /><p></p>",
    caret: "element:paragraph@0",
    typed:
      "<p>Pw</p><blockquote><p>X1w</p><hr /><p></p></blockquote><hr /><p>k</p>",
    by: "T2, U1, U4",
  },
  {
    name: "a quote in the content's last item",
    stored: `<ul><li>Pw</li><li>${QX("<p>X1w</p><hr>")}</li></ul>`,
    place: ruleNode("X1w"),
    placed: "node:horizontalrule",
    write:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><hr /><p></p></blockquote></li></ul><hr /><p></p>",
    caret: "element:paragraph@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><hr /><p></p></blockquote></li></ul><hr /><p>k</p>",
    by: "T2, U1, U4",
  },
  {
    name: "a quote ending in two rules",
    stored: RX(QX("<p>X1w</p><hr><hr>")),
    place: afterRule({ last: true }),
    placed: "element:quote@3",
    write:
      "<p>Pw</p><blockquote><p>X1w</p><hr /><hr /><p></p></blockquote><hr /><p>Nw</p>",
    caret: "text:Nw@0",
    typed:
      "<p>Pw</p><blockquote><p>X1w</p><hr /><hr /><p></p></blockquote><hr /><p>kNw</p>",
    by: "T2, U1, U5",
  },
  {
    name: "a quote then text in a lined item",
    stored: LI(`${QX("<p>X1w</p><hr>")}T2w`),
    place: ruleNode("X1w"),
    placed: "node:horizontalrule",
    write:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><hr /><p></p></blockquote></li></ul><hr /><ul><li>T2w</li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><hr /><p></p></blockquote></li></ul><hr /><ul><li>kT2w</li><li>Nw</li></ul>",
    by: "T2, U1, U5",
  },
  // the first of two rules in a quote: U1's paragraph has a rule after it,
  // and Divider keeps the head's write in it, as O5 at the root
  {
    name: "a quote ending in two rules, the first",
    stored: RX(QX("<p>X1w</p><hr><hr>")),
    place: ruleNode("X1w"),
    placed: "node:horizontalrule",
    write:
      "<p>Pw</p><blockquote><p>X1w</p><hr /></blockquote><hr /><blockquote><p></p><hr /></blockquote><p>Nw</p>",
    caret: "element:paragraph@0",
    typed:
      "<p>Pw</p><blockquote><p>X1w</p><hr /></blockquote><hr /><blockquote><p>k</p><hr /></blockquote><p>Nw</p>",
    by: "T2, U1, O5",
  },
];

describe("T2, U1, U5: Divider in a quote that ends in a rule", () => {
  for (const one of RULE_END_CELLS) {
    const [how, place] = one.place;
    const title = `${one.by === "control" ? "control: " : ""}${one.name}, ${how}${one.by === "control" ? "" : ` (${one.by})`}`;
    test(title, async () => {
      await expectEdit({
        stored: one.stored,
        place: then(place, expectCaret(one.placed)),
        action: button("Divider"),
        write: one.write,
        calls: 1,
        caret: one.caret,
        typed: one.typed,
        source: one.by,
      });
    });
  }
});

/** The place left a range (not collapsed). */
const expectRange: Step = async () => {
  expect(caretKey(), "a range").toContain("|");
};

// R2, Task 6b (U13): Divider over a non-collapsed range acts as Divider at
// a collapsed caret at the range's start, whichever end is the anchor; the
// range's content is kept, and one undo restores the range with its
// direction. Each cell runs forward and as its reversed twin with the same
// write, caret and letter after; a direction `<base>` already writes is
// titled a control.
describe("U13: Divider over a range acts at the range's start", () => {
  for (const one of DIVIDER_RANGE_CELLS) {
    for (const direction of ["forward", "backward"] as const) {
      const control = one.controls.includes(direction);
      const rule = `U13, T2${one.by === undefined ? "" : `, ${one.by}`}`;
      const title = `${control ? "control: " : ""}${one.name}, ${direction}${control ? "" : ` (${rule})`}`;
      const range =
        direction === "forward"
          ? rangeBetween(one.start, one.end)
          : rangeBetween(one.end, one.start);
      test(title, async () => {
        await expectEdit({
          stored: one.stored,
          // a range that holds nothing is collapsed by Lexical as it is set
          place:
            one.name === "nothing once resolved"
              ? range
              : then(range, expectRange),
          action: button("Divider"),
          write: one.write,
          calls: 1,
          caret: one.caret,
          typed: one.typed,
          source: rule,
        });
      });
    }
  }
});

// The same rule for a range a person makes by keys: Shift+Home from the end
// of a text led by an image (the range stops after the image), and Ctrl+A;
// each with its reversed twin set by code
const IMAGE_LED = `<p>Pw</p><p>${IMG}T1w</p>`;
const LINED_IMAGE_LED = LI(`${IMG}T1w<hr>`);
const ROOT_TWO = "<p>T0w</p><p>T1w</p>";
const LIST_TWO = "<ul><li>Pw</li><li>Nw</li></ul>";
const shiftHome = (word: string) =>
  then(at(word), keys("{Shift>}{Home}{/Shift}"), expectRange);
const selectAll = (word: string) =>
  then(at(word, 1), keys("{Control>}a{/Control}"), expectRange);
const byCodeRange = (from: string, fromAt: number, to: string, toAt: number) =>
  then(
    rangeBetween({ text: from, offset: fromAt }, { text: to, offset: toAt }),
    expectRange
  );

type KeyCell = {
  name: string;
  stored: string;
  place: Step;
  placed: string;
  write: string;
  caret: string;
  typed: string;
  control?: true;
};

const KEY_CELLS: KeyCell[] = [
  {
    name: "Shift+Home in a paragraph led by an image",
    stored: IMAGE_LED,
    place: shiftHome("T1w"),
    placed: "text:T1w@3|text:T1w@0",
    write: "<p>Pw</p><p><img /></p><hr /><p>T1w</p>",
    caret: "text:T1w@0",
    typed: "<p>Pw</p><p><img /></p><hr /><p>kT1w</p>",
    control: true,
  },
  {
    name: "Shift+Home in a paragraph led by an image, reversed",
    stored: IMAGE_LED,
    place: byCodeRange("T1w", 0, "T1w", 3),
    placed: "text:T1w@0|text:T1w@3",
    write: "<p>Pw</p><p><img /></p><hr /><p>T1w</p>",
    caret: "text:T1w@0",
    typed: "<p>Pw</p><p><img /></p><hr /><p>kT1w</p>",
  },
  {
    name: "Shift+Home in a lined item led by an image",
    stored: LINED_IMAGE_LED,
    place: shiftHome("T1w"),
    placed: "text:T1w@3|text:T1w@0",
    write:
      "<ul><li>Pw</li><li><img /></li></ul><hr /><ul><li>T1w<hr /></li><li>Nw</li></ul>",
    caret: "text:T1w@0",
    typed:
      "<ul><li>Pw</li><li><img /></li></ul><hr /><ul><li>kT1w<hr /></li><li>Nw</li></ul>",
    control: true,
  },
  {
    name: "Shift+Home in a lined item led by an image, reversed",
    stored: LINED_IMAGE_LED,
    place: byCodeRange("T1w", 0, "T1w", 3),
    placed: "text:T1w@0|text:T1w@3",
    write:
      "<ul><li>Pw</li><li><img /></li></ul><hr /><ul><li>T1w<hr /></li><li>Nw</li></ul>",
    caret: "text:T1w@0",
    typed:
      "<ul><li>Pw</li><li><img /></li></ul><hr /><ul><li>kT1w<hr /></li><li>Nw</li></ul>",
  },
  {
    name: "Ctrl+A over two paragraphs",
    stored: ROOT_TWO,
    place: selectAll("T0w"),
    placed: "text:T0w@0|text:T1w@3",
    write: "<hr /><p>T0w</p><p>T1w</p>",
    caret: "text:T0w@0",
    typed: "<hr /><p>kT0w</p><p>T1w</p>",
  },
  {
    name: "Ctrl+A over two paragraphs, reversed",
    stored: ROOT_TWO,
    place: byCodeRange("T1w", 3, "T0w", 0),
    placed: "text:T1w@3|text:T0w@0",
    write: "<hr /><p>T0w</p><p>T1w</p>",
    caret: "text:T0w@0",
    typed: "<hr /><p>kT0w</p><p>T1w</p>",
  },
  {
    name: "Ctrl+A over a list",
    stored: LIST_TWO,
    place: selectAll("Pw"),
    placed: "text:Pw@0|text:Nw@2",
    write: "<hr /><ul><li>Pw</li><li>Nw</li></ul>",
    caret: "text:Pw@0",
    typed: "<hr /><ul><li>kPw</li><li>Nw</li></ul>",
  },
  {
    name: "Ctrl+A over a list, reversed",
    stored: LIST_TWO,
    place: byCodeRange("Nw", 2, "Pw", 0),
    placed: "text:Nw@2|text:Pw@0",
    write: "<hr /><ul><li>Pw</li><li>Nw</li></ul>",
    caret: "text:Pw@0",
    typed: "<hr /><ul><li>kPw</li><li>Nw</li></ul>",
  },
];

describe("U13: Divider over a range made by keys", () => {
  for (const one of KEY_CELLS) {
    test(`${one.control ? "control: " : ""}${one.name}${one.control ? "" : " (U13, T2)"}`, async () => {
      await expectEdit({
        stored: one.stored,
        place: then(one.place, expectCaret(one.placed)),
        action: button("Divider"),
        write: one.write,
        calls: 1,
        caret: one.caret,
        typed: one.typed,
        source: "U13, T2",
      });
    });
  }
});
