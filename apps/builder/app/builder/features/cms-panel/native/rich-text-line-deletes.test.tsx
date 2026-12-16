import { describe, expect, test } from "vitest";
import { act } from "react-dom/test-utils";
import { $isHeadingNode } from "@lexical/rich-text";
import { $isListItemNode } from "@lexical/list";
import { $dfs } from "@lexical/utils";
import {
  $getSelection,
  $isRangeSelection,
  type ElementNode,
  type LexicalNode,
} from "lexical";
import { isLinedContainer } from "./rich-text-line-node";
import {
  at,
  backspace,
  beside,
  caretKey,
  containerPoint,
  del,
  expectEdit,
  IMG,
  imageNode,
  itemPoint,
  keys,
  letter,
  LI,
  lineBack,
  lineForward,
  mount,
  nodeSelect,
  range,
  recordEdit,
  short,
  type Step,
  then,
  W,
  WJ,
  WN,
  wordBack,
  wordForward,
} from "./rich-text-line-test-kit";
import { undoDepth } from "./rich-text-line-test-kit-branch";
import { keyChangesNothingCells } from "./rich-text-line-cells-key-changes-nothing";
import keyChangesNothingJson from "./__fixtures__/rich-text-line-base-key-changes-nothing.json";
import { exportRichTextHtml } from "./rich-text-html";
import { click, editorOf, lastHtml, settle } from "./rich-text-test-harness";

describe("the delete precedence (5.8)", () => {
  test("the empty line's rule runs before Lexical's join", async () => {
    await expectEdit({
      stored: LI("T0w<hr>"),
      place: itemPoint(1, 2),
      action: backspace,
      write: W("<li>T0w</li>"),
      source: "spec 5.3",
    });
  });

  test("the line break at a block's edge runs before Lexical's merge", async () => {
    await expectEdit({
      stored: LI("<blockquote><p>Q0w</p></blockquote><br>"),
      place: at("Q0w"),
      action: del,
      write: W("<li><blockquote><p>Q0w</p></blockquote></li>"),
      source: "D3, check V6",
    });
  });

  test("the item-start join runs before Lexical's delete", async () => {
    await expectEdit({
      stored:
        "<ul><li>X0w<blockquote><p>X1w</p><hr></blockquote></li><li>Nw</li></ul>",
      place: at("Nw", 0),
      action: backspace,
      write: "<ul><li>X0w<blockquote><p>X1w</p></blockquote>Nw</li></ul>",
      source: "check V12",
    });
  });
});

type Row = {
  name: string;
  stored: string;
  place: Step;
  action: Step;
  write: string | null;
  caret?: string;
  typed?: string;
  source: string;
};

const RBQ = LI("<hr><br><blockquote><p>Q2w</p></blockquote>");
const QB = LI("<blockquote><p>Q0w</p></blockquote><br>");
const BQ = LI("<br><blockquote><p>Q1w</p></blockquote>");
const QR = LI("<blockquote><p>Q0w</p></blockquote><hr>");
const RQ = LI("<hr><blockquote><p>Q1w</p></blockquote>");
const QRT = LI("<blockquote><p>Q0w</p></blockquote><hr>T2w");
const TRQ = LI("T0w<hr><blockquote><p>Q2w</p></blockquote>");
const TR = LI("T0w<hr>");
const V12 =
  "<ul><li>X0w<blockquote><p>X1w</p><hr></blockquote></li><li>Nw</li></ul>";

const ROWS: Row[] = [
  {
    name: "D3 fourth case: RBQ Backspace",
    stored: RBQ,
    place: at("Q2w", 0),
    action: backspace,
    write: W("<li><hr /><blockquote><p>Q2w</p></blockquote></li>"),
    source: "D3, check V6",
  },
  {
    name: "RBQ Ctrl+Backspace",
    stored: RBQ,
    place: at("Q2w", 0),
    action: wordBack,
    write: W("<li><hr /><blockquote><p>Q2w</p></blockquote></li>"),
    source: "D3 (word form)",
  },
  {
    name: "RBQ line form",
    stored: RBQ,
    place: at("Q2w", 0),
    action: lineBack,
    write: W("<li><hr /><blockquote><p>Q2w</p></blockquote></li>"),
    source: "D3 (line form)",
  },
  {
    name: "QBQ Backspace",
    stored: LI(
      "<blockquote><p>Q0w</p></blockquote><br><blockquote><p>Q2w</p></blockquote>"
    ),
    place: at("Q2w", 0),
    action: backspace,
    write: W(
      "<li><blockquote><p>Q0w</p></blockquote><blockquote><p>Q2w</p></blockquote></li>"
    ),
    source: "from M50; check V6 (QBQ: the head's write)",
  },
  {
    name: "BQB Backspace",
    stored: LI("<br><blockquote><p>Q1w</p></blockquote><br>"),
    place: at("Q1w", 0),
    action: backspace,
    write: W("<li><blockquote><p>Q1w</p></blockquote><br /></li>"),
    source: "D3, spec 5.7",
  },
  {
    name: "QB Delete",
    stored: QB,
    place: at("Q0w"),
    action: del,
    write: W("<li><blockquote><p>Q0w</p></blockquote></li>"),
    source: "check V6",
  },
  {
    name: "QB Ctrl+Delete (round 9)",
    stored: QB,
    place: at("Q0w"),
    action: wordForward,
    write: W("<li><blockquote><p>Q0w</p></blockquote></li>"),
    source: "D3",
  },
  {
    name: "QB line form",
    stored: QB,
    place: at("Q0w"),
    action: lineForward,
    write: W("<li><blockquote><p>Q0w</p></blockquote></li>"),
    source: "D3",
  },
  {
    name: "QBT Delete",
    stored: LI("<blockquote><p>Q0w</p></blockquote><br>T2w"),
    place: at("Q0w"),
    action: del,
    write: W("<li><blockquote><p>Q0w</p></blockquote>T2w</li>"),
    source: "D3, check V6",
  },
  {
    name: "HB Delete",
    stored: LI("<h3>H0w</h3><br>"),
    place: at("H0w"),
    action: del,
    write: W("<li><h3>H0w</h3></li>"),
    source: "check V6",
  },
  {
    name: "BQ el1 Delete (round 9)",
    stored: BQ,
    place: itemPoint(1, 1),
    action: del,
    write: W("<li><br />Q1w</li>"),
    caret: "text:Q1w@0",
    source: "spec 5.7; P7-Delete (carry)",
  },
  {
    name: "BQ el1 Ctrl+Delete (round 9)",
    stored: BQ,
    place: itemPoint(1, 1),
    action: wordForward,
    write: W("<li><br />Q1w</li>"),
    caret: "text:Q1w@0",
    source: "spec 5.7; P7-Ctrl+Delete (carry)",
  },
  // P7-Backspace, P7-Ctrl+Backspace, P7-lineBack: the emptied line keeps
  // the caret, and a letter lands before the quote, outside it (T33.1)
  {
    name: "BQ el1 Backspace removes the line break only",
    stored: BQ,
    place: itemPoint(1, 1),
    action: backspace,
    write: W("<li><blockquote><p>Q1w</p></blockquote></li>"),
    caret: "element:listitem@0",
    typed: W("<li>k<blockquote><p>Q1w</p></blockquote></li>"),
    source: "P7-Backspace (carry): D18, 5.4, D3 fourth case; T33.1 (P14-1)",
  },
  {
    name: "BQ el1 Ctrl+Backspace",
    stored: BQ,
    place: itemPoint(1, 1),
    action: wordBack,
    write: W("<li><blockquote><p>Q1w</p></blockquote></li>"),
    caret: "element:listitem@0",
    typed: W("<li>k<blockquote><p>Q1w</p></blockquote></li>"),
    source: "P7-Ctrl+Backspace (carry): the twin rule; T33.1 (P14-1)",
  },
  {
    name: "BQ el1 line form backward",
    stored: BQ,
    place: itemPoint(1, 1),
    action: lineBack,
    write: W("<li><blockquote><p>Q1w</p></blockquote></li>"),
    caret: "element:listitem@0",
    typed: W("<li>k<blockquote><p>Q1w</p></blockquote></li>"),
    source: "P7-lineBack (carry); T33.1 (P14-1)",
  },
  {
    name: "BQ el1 line form forward removes nothing",
    stored: BQ,
    place: itemPoint(1, 1),
    action: lineForward,
    write: null,
    caret: "element:listitem@1",
    source: "P7-lineForward (carry): 5.8 F2",
  },
  {
    name: "D9: Delete at a quote's end removes the rule after",
    stored: QR,
    place: at("Q0w"),
    action: del,
    write: W("<li><blockquote><p>Q0w</p></blockquote></li>"),
    source: "derived (D9); measured",
  },
  {
    name: "D9: the same from QR@1",
    stored: QR,
    place: itemPoint(1, 1),
    action: del,
    write: W("<li><blockquote><p>Q0w</p></blockquote></li>"),
    source: "D9",
  },
  {
    name: "D9: Ctrl+Delete from QR@1",
    stored: QR,
    place: itemPoint(1, 1),
    action: wordForward,
    write: W("<li><blockquote><p>Q0w</p></blockquote></li>"),
    source: "D9, spec 5.7",
  },
  {
    name: "D9: Backspace at a quote's start removes the rule before",
    stored: RQ,
    place: at("Q1w", 0),
    action: backspace,
    write: W("<li><blockquote><p>Q1w</p></blockquote></li>"),
    source: "derived (D9); measured",
  },
  {
    name: "D9: the same from RQ@1",
    stored: RQ,
    place: itemPoint(1, 1),
    action: backspace,
    write: W("<li><blockquote><p>Q1w</p></blockquote></li>"),
    source: "D9",
  },
  {
    name: "D9: Ctrl+Backspace from RQ@1",
    stored: RQ,
    place: itemPoint(1, 1),
    action: wordBack,
    write: W("<li><blockquote><p>Q1w</p></blockquote></li>"),
    source: "D9, spec 5.7",
  },
  {
    name: "D9: a heading",
    stored: LI("<h3>H0w</h3><hr>"),
    place: at("H0w"),
    action: del,
    write: W("<li><h3>H0w</h3></li>"),
    source: "derived (D9); measured",
  },
  {
    name: "D9: a code block",
    stored: LI("<hr><pre><code>C1w</code></pre>"),
    place: at("C1w", 0),
    action: backspace,
    write: W("<li><pre><code>C1w</code></pre></li>"),
    source: "derived (D9); measured",
  },
  {
    name: "D9 in a lined quote",
    stored: "<blockquote>X0w<h3>H1w</h3><hr></blockquote>",
    place: at("H1w"),
    action: del,
    write: "<blockquote>X0w<h3>H1w</h3></blockquote>",
    source: "derived (D9); measured",
  },
  {
    name: "U8: a quote and a rule at the root, Delete at the quote's end removes the rule",
    stored: "<blockquote><p>Q0w</p></blockquote><hr><p>Nw</p>",
    place: at("Q0w"),
    action: del,
    write: "<blockquote><p>Q0w</p></blockquote><p>Nw</p>",
    source: "R2 U8 (was: from M63; D9 (round 7), the head's Delete)",
  },
  {
    name: "V5: a line break before a rule keeps (word form)",
    stored: LI("<br><hr>"),
    place: at("Nw", 0),
    action: wordBack,
    write: WN("<li><br />Nw</li>"),
    source: "check V5",
  },
  {
    name: "V5: QRT Ctrl+Delete",
    stored: QRT,
    place: at("Q0w"),
    action: wordForward,
    write: W("<li><blockquote><p>Q0w</p></blockquote>T2w</li>"),
    source: "check V5",
  },
  {
    name: "V5: TRQ Ctrl+Delete",
    stored: TRQ,
    place: at("T0w"),
    action: wordForward,
    write: W("<li>T0w<blockquote><p>Q2w</p></blockquote></li>"),
    source: "check V5, D5",
  },
  {
    name: "V5: TRQ Ctrl+Backspace",
    stored: TRQ,
    place: at("Q2w", 0),
    action: wordBack,
    write: W("<li>T0w<blockquote><p>Q2w</p></blockquote></li>"),
    source: "check V5, D5",
  },
  {
    name: "V5: TRQ line form forward",
    stored: TRQ,
    place: at("T0w"),
    action: lineForward,
    write: W("<li>T0w<blockquote><p>Q2w</p></blockquote></li>"),
    source: "D5 (word and line forms)",
  },
  {
    name: "V5: TRQ line form backward",
    stored: TRQ,
    place: at("Q2w", 0),
    action: lineBack,
    write: W("<li>T0w<blockquote><p>Q2w</p></blockquote></li>"),
    source: "D5 (word and line forms)",
  },
  {
    name: "KS1: TRT Ctrl+Backspace",
    stored: LI("T0w<hr>T2w"),
    place: at("T2w", 0),
    action: wordBack,
    write: W("<li>T0wT2w</li>"),
    source: "from M9; spec 5.7",
  },
  {
    name: "KS1: QRT Ctrl+Backspace, only the rule goes",
    stored: QRT,
    place: at("T2w", 0),
    action: wordBack,
    write: W("<li><blockquote><p>Q0w</p></blockquote>T2w</li>"),
    source: "derived (spec 5.7); measured",
  },
  {
    name: "KS2: BRT Backspace",
    stored: LI("<br><hr>T2w"),
    place: at("T2w", 0),
    action: backspace,
    write: W("<li><br />T2w</li>"),
    source: "from M10a; spec 5.7",
  },
  {
    name: "KS3: TR Nw@0 Backspace",
    stored: TR,
    place: at("Nw", 0),
    action: backspace,
    write: WN("<li>T0wNw</li>"),
    source: "from M11a; spec 5.7",
  },
  {
    name: "KS3: TR Nw@0 Ctrl+Backspace",
    stored: TR,
    place: at("Nw", 0),
    action: wordBack,
    write: WN("<li>T0wNw</li>"),
    source: "from M11a (M11e equal); 5.8",
  },
  {
    name: "KS3: TR Nw@0 line form",
    stored: TR,
    place: at("Nw", 0),
    action: lineBack,
    write: WN("<li>T0wNw</li>"),
    source: "from M11a (M11f equal); 5.8",
  },
  {
    name: "KS3: TQR Nw@0 Backspace",
    stored: LI("T0w<blockquote><p>Q1w</p></blockquote><hr>"),
    place: at("Nw", 0),
    action: backspace,
    write: WN("<li>T0w<blockquote><p>Q1w</p></blockquote>Nw</li>"),
    source: "from M11b; spec 5.7",
  },
  {
    name: "KS3: ol TR",
    stored: "<ol><li>Pw</li><li>T0w<hr></li><li>Nw</li></ol>",
    place: at("Nw", 0),
    action: backspace,
    write: "<ol><li>Pw</li><li>T0wNw</li></ol>",
    source: "from M11c; spec 5.7",
  },
  {
    name: "FS3: a range Backspace",
    stored: TR,
    place: range("Pw", 1, "T0w", 2),
    action: backspace,
    write: "<ul><li>Pw<hr /></li><li>Nw</li></ul>",
    source: "from M11d; spec 5.7",
  },
  {
    name: "KS4: depth 2 RT",
    stored:
      "<ul><li>Aw<ul><li>Pw</li><li><hr>T1w</li><li>Nw</li></ul></li><li>Zw</li></ul>",
    place: at("T1w", 0),
    action: backspace,
    write:
      "<ul><li>Aw<ul><li>Pw</li></ul></li><li><hr />T1w<ul><li>Nw</li></ul></li><li>Zw</li></ul>",
    source: "from M12a; spec 5.7",
  },
  {
    name: "KS4: depth 2 TRT",
    stored:
      "<ul><li>Aw<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul></li><li>Zw</li></ul>",
    place: at("T2w", 0),
    action: backspace,
    write:
      "<ul><li>Aw<ul><li>Pw</li></ul></li><li>T0w<hr />T2w<ul><li>Nw</li></ul></li><li>Zw</li></ul>",
    source: "from M12b; spec 5.7",
  },
  {
    name: "V12: Backspace after an item whose quote ends in a rule",
    stored: V12,
    place: at("Nw", 0),
    action: backspace,
    write: "<ul><li>X0w<blockquote><p>X1w</p></blockquote>Nw</li></ul>",
    source: "check V12",
  },
  {
    name: "V12: Ctrl+Backspace",
    stored: V12,
    place: at("Nw", 0),
    action: wordBack,
    write: "<ul><li>X0w<blockquote><p>X1w</p></blockquote>Nw</li></ul>",
    source: "5.8 (word and line forms join)",
  },
  {
    name: "V12: line form",
    stored: V12,
    place: at("Nw", 0),
    action: lineBack,
    write: "<ul><li>X0w<blockquote><p>X1w</p></blockquote>Nw</li></ul>",
    source: "5.8",
  },
  {
    name: "map 1 group 9: an item holding only a rule",
    stored: "<ul><li><hr></li><li>Nw</li></ul>",
    place: at("Nw", 0),
    action: backspace,
    write: "<ul><li>Nw</li></ul>",
    source: "derived from M11a; measured",
  },
  {
    name: "P1: Backspace at a quote that leads the first item",
    stored: "<ul><li><blockquote><p>Q0w</p></blockquote>T1w</li></ul>",
    place: at("Q0w", 0),
    action: backspace,
    write: null,
    caret: "text:Q0w@0",
    source: "from P12a (confirm); spec 5.7, 5.5",
  },
  {
    name: "P4: the code form",
    stored: "<ul><li><pre><code>C0w</code></pre>T1w</li></ul>",
    place: at("C0w", 0),
    action: backspace,
    write: "<ul><li>C0w<br />T1w</li></ul>",
    caret: "text:C0w@0",
    source: "from P12b (already ruled); spec 5.7, 5.5",
  },
  {
    name: "Backspace at a nested first item's line",
    stored: "<ul><li>Aw<ul><li>T0w<hr></li><li>Nw</li></ul></li></ul>",
    place: at("T0w", 0),
    action: backspace,
    write: "<ul><li>Aw</li><li>T0w<hr /><ul><li>Nw</li></ul></li></ul>",
    source: "from M1a; 5.8 Measure",
  },
  {
    name: "the same, word form",
    stored: "<ul><li>Aw<ul><li>T0w<hr></li><li>Nw</li></ul></li></ul>",
    place: at("T0w", 0),
    action: wordBack,
    write: "<ul><li>AwT0w<hr /><ul><li>Nw</li></ul></li></ul>",
    caret: "text:AwT0w@2",
    source: "from M1b (ruled base); 5.8",
  },
  {
    name: "Backspace at a top-level first item's line",
    stored: "<ul><li>T0w<hr></li><li>Nw</li></ul>",
    place: at("T0w", 0),
    action: backspace,
    write: "<p>T0w</p><hr /><ul><li>Nw</li></ul>",
    source: "from M1c; 5.8",
  },
  {
    name: "Backspace at a quote's first line",
    stored: "<p>Pw</p><blockquote>X1w<hr></blockquote>",
    place: at("X1w", 0),
    action: backspace,
    write: "<p>PwX1w</p><hr />",
    caret: "text:PwX1w@2",
    source: "from M2a (ruled base); 5.8 Measure",
  },
  {
    name: "the same, a quote with a paragraph",
    stored: "<p>Pw</p><blockquote>X1w<p>X2w</p></blockquote>",
    place: at("X1w", 0),
    action: backspace,
    write: "<p>PwX1w</p><p>X2w</p>",
    caret: "text:PwX1w@2",
    source: "from M2b (ruled base); 5.8",
  },
  // the line form at the same first lines: measured, <base> writes the same
  {
    name: "a nested first item's line, line form",
    stored: "<ul><li>Aw<ul><li>T0w<hr></li><li>Nw</li></ul></li></ul>",
    place: at("T0w", 0),
    action: lineBack,
    write: "<ul><li>AwT0w<hr /><ul><li>Nw</li></ul></li></ul>",
    caret: "text:AwT0w@2",
    source: "measured: <base> writes the same",
  },
  {
    name: "a quote's first line, line form",
    stored: "<p>Pw</p><blockquote>X1w<hr></blockquote>",
    place: at("X1w", 0),
    action: lineBack,
    write: "<p>PwX1w</p><hr />",
    caret: "text:PwX1w@2",
    source: "measured: <base> writes the same",
  },
  {
    name: "a quote with a paragraph, line form",
    stored: "<p>Pw</p><blockquote>X1w<p>X2w</p></blockquote>",
    place: at("X1w", 0),
    action: lineBack,
    write: "<p>PwX1w</p><p>X2w</p>",
    caret: "text:PwX1w@2",
    source: "measured: <base> writes the same",
  },
  {
    name: "a quote with a line break in its first line, Backspace",
    stored: "<p>Pw</p><blockquote>X1w<br>X2w</blockquote>",
    place: at("X1w", 0),
    action: backspace,
    write: "<p>PwX1w<br />X2w</p>",
    caret: "text:PwX1w@2",
    source: "measured: <base> writes the same",
  },
  {
    name: "a quote with a line break in its first line, word form",
    stored: "<p>Pw</p><blockquote>X1w<br>X2w</blockquote>",
    place: at("X1w", 0),
    action: wordBack,
    write: "<p>PwX1w<br />X2w</p>",
    caret: "text:PwX1w@2",
    source: "measured: <base> writes the same",
  },
  // a code block or a heading in a root quote after a root rule is not
  // 16.10's shape: the head's delete (measured, <base> writes the same)
  {
    name: "a code block in a root quote after a root rule, Backspace at its start: U8, the rule goes",
    stored: "<hr><blockquote><pre><code>C0w</code></pre></blockquote>",
    place: at("C0w", 0),
    action: backspace,
    write: "<blockquote><pre><code>C0w</code></pre></blockquote>",
    caret: "text:C0w@0",
    source:
      "R2 U8 (was: measured, <base> writes <hr /><blockquote><p>C0w</p></blockquote>)",
  },
  {
    name: "the same, word form",
    stored: "<hr><blockquote><pre><code>C0w</code></pre></blockquote>",
    place: at("C0w", 0),
    action: wordBack,
    write: null,
    caret: "text:C0w@0",
    source: "measured: <base> writes the same",
  },
  {
    name: "the same, line form",
    stored: "<hr><blockquote><pre><code>C0w</code></pre></blockquote>",
    place: at("C0w", 0),
    action: lineBack,
    write: null,
    caret: "text:C0w@0",
    source: "measured: <base> writes the same",
  },
  {
    name: "a heading in a root quote after a root rule, line form at its start",
    stored: "<hr><blockquote><h3>H0w</h3></blockquote>",
    place: at("H0w", 0),
    action: lineBack,
    write: null,
    caret: "text:H0w@0",
    source: "measured: <base> writes the same",
  },
];

describe("deletes at a resolved caret (D3 fourth case, D9, D5, V5, V6, V12, KS1 to KS4)", () => {
  for (const row of ROWS) {
    test(row.name, async () => {
      await expectEdit({
        stored: row.stored,
        place: row.place,
        action: row.action,
        write: row.write,
        caret: row.caret,
        typed: row.typed,
        source: row.source,
      });
    });
  }
});

describe("T49.1: Backspace at the start of a later line of a nested item outdents the item, as at the head (M-g2)", () => {
  const D2 = (middle: string) =>
    `<ul><li>Aw<ul><li>Pw</li><li>${middle}</li><li>Nw</li></ul></li></ul>`;
  const OUTDENTED = (middle: string) =>
    `<ul><li>Aw<ul><li>Pw</li></ul></li><li>${middle}<ul><li>Nw</li></ul></li></ul>`;
  const cells = [
    [
      "control: d2 TRT, Backspace at T2w@0",
      "T0w<hr>T2w",
      "T2w",
      "T0w<hr />",
      "T2w",
    ],
    [
      "control: d2 TQT, Backspace at T2w@0",
      "T0w<blockquote><p>Q1w</p></blockquote>T2w",
      "T2w",
      "T0w<blockquote><p>Q1w</p></blockquote>",
      "T2w",
    ],
    [
      "control: d2 T0w<br>T1w<hr>, Backspace at T1w@0",
      "T0w<br>T1w<hr>",
      "T1w",
      "T0w<br />",
      "T1w<hr />",
    ],
    [
      "control, ordinary content: a nested plain item T0w<br>T1w, Backspace at T1w@0",
      "T0w<br>T1w",
      "T1w",
      "T0w<br />",
      "T1w",
    ],
  ] as const;
  for (const [name, middle, word, before, after] of cells) {
    test(name, async () => {
      await expectEdit({
        stored: D2(middle),
        place: at(word, 0),
        action: backspace,
        write: OUTDENTED(`${before}${after}`),
        caret: `text:${word}@0`,
        typed: OUTDENTED(`${before}k${after}`),
        source: "M-g2 at <base> (T49.1)",
      });
    });
  }
});

describe("an image at a lined item's end, Delete (M27, T27, T28)", () => {
  const stored = LI(`<blockquote><p>Q0w</p></blockquote>${IMG}`);
  test("a caret directly after an image that ends a lined item: Delete joins the next item, the image stays", async () => {
    await expectEdit({
      stored,
      place: imageNode(),
      action: del,
      write: WN("<li><blockquote><p>Q0w</p></blockquote><img />Nw</li>"),
      source: "M27 (carry, re-ruled T27.2); check 3's edge-child rule",
    });
  });
  test("a caret directly after an image that ends a lined item: Backspace removes the image", async () => {
    await expectEdit({
      stored,
      place: imageNode(),
      action: backspace,
      write: W("<li><blockquote><p>Q0w</p></blockquote></li>"),
      source:
        "M21a (T28; the caret is Task 16's); check 3 (only Backspace just after an image removes it)",
    });
  });
  describe("a node selection (D15)", () => {
    test("an image node-selected at a lined item's end, Backspace: the image goes (set by code; ArrowRight reaches it too, T70.6)", async () => {
      await expectEdit({
        stored,
        place: nodeSelect("cms-image"),
        action: backspace,
        write: W("<li><blockquote><p>Q0w</p></blockquote></li>"),
        typed: W("<li><blockquote><p>Q0wk</p></blockquote></li>"),
        source: "M21a (T28; the caret is Task 16's); D15",
      });
    });
    test("an image node-selected at a lined item's end, Delete: the image goes, Nw stays its own item (set by code; ArrowRight reaches it too, T70.6)", async () => {
      await expectEdit({
        stored,
        place: nodeSelect("cms-image"),
        action: del,
        write: W("<li><blockquote><p>Q0w</p></blockquote></li>"),
        source: "D15; T28",
      });
    });
  });
});

/**
 * The delete cells at an empty line (5.3, 5.7): "join" cells have no rule
 * in the delete's direction, "rule" cells remove the one rule. The word
 * and line forms give the character form's write (5.7).
 */
type Cell = { write: string; join: boolean };
const EMPTY_LINE: ReadonlyArray<readonly [string, string, number, Cell, Cell]> =
  [
    [
      "TR@2",
      LI("T0w<hr>"),
      2,
      { write: W("<li>T0w</li>"), join: false },
      { write: WN("<li>T0w<hr />Nw</li>"), join: true },
    ],
    [
      "RT@0",
      LI("<hr>T1w"),
      0,
      { write: WJ("<li>Pw<hr />T1w</li>"), join: true },
      { write: W("<li>T1w</li>"), join: false },
    ],
    [
      "RR@0",
      LI("<hr><hr>"),
      0,
      { write: WJ("<li>Pw<hr /><hr /></li>"), join: true },
      { write: W("<li><hr /></li>"), join: false },
    ],
    [
      "RR@1",
      LI("<hr><hr>"),
      1,
      { write: W("<li><hr /></li>"), join: false },
      { write: W("<li><hr /></li>"), join: false },
    ],
    [
      "RR@2",
      LI("<hr><hr>"),
      2,
      { write: W("<li><hr /></li>"), join: false },
      // for lineForward ruled, not built at the carry (spec 5.7; T14.14)
      { write: WN("<li><hr /><hr />Nw</li>"), join: true },
    ],
  ];

/** The action, with every selection committed during it recorded. */
const recordingPoints =
  (action: Step, points: string[]): Step =>
  async () => {
    const editor = editorOf()!;
    const off = editor.registerUpdateListener(({ editorState }) => {
      editorState.read(() => {
        const selection = $getSelection();
        if ($isRangeSelection(selection) === false) {
          return;
        }
        for (const point of [selection.anchor, selection.focus]) {
          const node: LexicalNode = point.getNode();
          if (isLinedContainer(node)) {
            points.push(`${node.getType()}@${point.offset}`);
          }
        }
      });
    });
    try {
      await action();
    } finally {
      off();
    }
  };

describe("the delete cells at an empty line (5.3, 5.7)", () => {
  const BACK: ReadonlyArray<readonly [string, Step]> = [
    ["Backspace", backspace],
    ["Ctrl+Backspace", wordBack],
    ["lineBack", lineBack],
  ];
  const FORWARD: ReadonlyArray<readonly [string, Step]> = [
    ["Delete", del],
    ["Ctrl+Delete", wordForward],
    ["lineForward", lineForward],
  ];
  for (const [point, stored, offset, back, forward] of EMPTY_LINE) {
    for (const [keys, cell] of [
      [BACK, back],
      [FORWARD, forward],
    ] as const) {
      for (const [key, action] of keys) {
        test(`${point} ${key}`, async () => {
          const onContainer: string[] = [];
          await expectEdit({
            stored,
            place: itemPoint(1, offset),
            action: cell.join ? recordingPoints(action, onContainer) : action,
            write: cell.write,
            source: "spec 5.3, 5.7",
          });
          // 5.3: no point is ever held on a container for a delete
          expect(onContainer).toEqual([]);
        });
      }
    }
  }
});

describe("an empty line outside 5.3's join cells keeps Lexical's word and line delete", () => {
  // the first item's empty first line before a rule, no item before:
  // measured, <base> writes the same
  const FIRST = "<ul><li><hr>T1w</li><li>Nw</li></ul>";
  test("the first item's empty first line, word form backward", async () => {
    await expectEdit({
      stored: FIRST,
      place: itemPoint(0, 0),
      action: wordBack,
      write: null,
      source: "measured: <base> writes the same",
    });
  });
  test("the first item's empty first line, line form backward: the value stays", async () => {
    const record = await recordEdit({
      stored: FIRST,
      place: itemPoint(0, 0),
      action: lineBack,
    });
    expect(record.write ?? record.htmlBefore).toBe(
      "<ul><li><hr />T1w</li><li>Nw</li></ul>"
    );
  });
  test("the first item's empty first line, Backspace: the line lifts with the item as an empty paragraph holding the caret", async () => {
    await expectEdit({
      stored: FIRST,
      place: itemPoint(0, 0),
      action: backspace,
      write: "<p></p><hr /><p>T1w</p><ul><li>Nw</li></ul>",
      caret: "element:paragraph@0",
      source: "T33.5 (P14-8): the branch's write; 5.3",
    });
  });
});

describe("T33.4: forward at an emptied line before a quote (P14-7, 16.10)", () => {
  const QUOTE = "<blockquote><p>Q1w</p></blockquote>";
  for (const [shape, rule, line] of [
    ["LI(k<blockquote>)", "", "element:listitem@0"],
    ["LI(<hr>k<blockquote>)", "<hr />", "element:listitem@1"],
  ] as const) {
    const stored = LI(`${rule}k${QUOTE}`);
    const emptied = W(`<li>${rule}${QUOTE}</li>`);
    for (const [key, action, caret, removes] of [
      ["Delete", del, "text:Q1w@0", "removes the empty line, the quote stays"],
      [
        "Ctrl+Delete",
        wordForward,
        "text:Q1w@0",
        "gives Delete's write (the empty line goes)",
      ],
      ["lineForward", lineForward, line, "removes nothing"],
    ] as const) {
      test(`${shape}, a click after k, Backspace, then ${key} ${removes}: no onChange, no undo step`, async () => {
        const onChange = await mount(stored);
        await then(at("k"), backspace)();
        const editor = editorOf()!;
        expect(short(lastHtml(onChange)), "the Backspace").toBe(emptied);
        expect(caretKey(editor), "the emptied line holds the caret").toBe(line);
        const depth = undoDepth();
        onChange.mockClear();
        await action();
        expect(
          onChange,
          "16.10: the value is unchanged"
        ).not.toHaveBeenCalled();
        expect(short(exportRichTextHtml(editor))).toBe(emptied);
        expect(caretKey(editor), "caret").toBe(caret);
        expect(undoDepth(), "no undo step").toEqual(depth);
        await keys("{Control>}z{/Control}")();
        expect(short(lastHtml(onChange)), "one undo undoes the Backspace").toBe(
          W(`<li>${rule}k${QUOTE}</li>`)
        );
      });
    }
  }
});

describe("T33.6: an empty heading in a root quote after a root rule (P14-9)", () => {
  /** An element point at offset 0 of the first heading, set directly. */
  const headingStart: Step = async () => {
    const editor = editorOf()!;
    await click(editor.getRootElement());
    await act(async () => {
      editor.update(() => {
        const heading = $dfs().find(({ node }) => $isHeadingNode(node));
        expect(heading, "the heading").toBeDefined();
        (heading!.node as ElementNode).select(0, 0);
      });
    });
    await settle();
  };
  test("Backspace removes the root rule (U8); the value handed out is <base>'s (no text: empty; not a fixed point)", async () => {
    await expectEdit({
      stored: "<hr><blockquote><h3></h3></blockquote>",
      place: headingStart,
      action: backspace,
      // <base>'s write, recorded as a literal (T33.6): a value with no text
      // is handed out empty, so U8's write (the rule gone, the quote and
      // its heading kept) hands out the same
      write: "",
      caret: "element:heading@0",
      fixedPoint: false,
      source:
        "R2 U8 (was T33.6 (P14-9): <base>'s caret element:paragraph@0, the rule and the quote gone)",
    });
  });
});

describe("F2 in R1, and check 5's delete rules (Step 1b)", () => {
  const C = LI("<blockquote><p>Q0w</p></blockquote><br>T2w");
  test("C: Backspace at the start of a line that starts with a break after a quote removes the break; the caret at the quote's end", async () => {
    await expectEdit({
      stored: C,
      place: itemPoint(1, 1),
      action: backspace,
      write: W("<li><blockquote><p>Q0w</p></blockquote>T2w</li>"),
      caret: "text:Q0w@3",
      source: "D18 step 1, D3 fourth case (check 2, C)",
    });
  });
  test("C: Delete there removes the same break; the caret stays at the line's start", async () => {
    await expectEdit({
      stored: C,
      place: itemPoint(1, 1),
      action: del,
      write: W("<li><blockquote><p>Q0w</p></blockquote>T2w</li>"),
      caret: "text:T2w@0",
      source: "D18 step 1 (check 2, C)",
    });
  });

  const ENDING_IMAGE = LI(`<blockquote><p>Q0w${IMG}</p></blockquote>T1w`);
  for (const [name, action] of [
    ["Backspace", backspace],
    ["the word form", wordBack],
    ["the line form", lineBack],
  ] as const) {
    test(`16.12: ${name} at a line's start after a block that ends in an image joins, the image stays`, async () => {
      await expectEdit({
        stored: ENDING_IMAGE,
        place: at("T1w", 0),
        action,
        write: W("<li><blockquote><p>Q0w<img />T1w</p></blockquote></li>"),
        source: "D3 case 2, check 5, 16.12",
      });
    });
  }

  const LINK = `<a href="https://example.org/">L1w</a>`;
  const CODE = "<pre><code>C0w</code></pre>";
  const REFUSED: ReadonlyArray<readonly [string, string, Step]> = [
    [
      "before an image that starts a quote, a code block before it",
      LI(`${CODE}<blockquote><p>${IMG}Q1w</p></blockquote>`),
      beside("cms-image", "before"),
    ],
    [
      "before an image that starts a line",
      LI(`${CODE}${IMG}T1w`),
      itemPoint(1, { after: 0 }),
    ],
    [
      "ordinary content, a quote",
      `${CODE}<blockquote><p>${IMG}Q1w</p></blockquote>`,
      beside("cms-image", "before"),
    ],
    [
      "ordinary content, a paragraph",
      `${CODE}<p>${IMG}T1w</p>`,
      beside("cms-image", "before"),
    ],
    [
      "a leading link, lined",
      LI(`${CODE}${LINK}T1w`),
      itemPoint(1, { after: 0 }),
    ],
    [
      "a leading link, ordinary content",
      `${CODE}<p>${LINK}T1w</p>`,
      beside("link", "before"),
    ],
  ];
  for (const [name, stored, place] of REFUSED) {
    for (const [key, action] of [
      ["Backspace", backspace],
      ["Ctrl+Backspace", wordBack],
      ["lineBack", lineBack],
    ] as const) {
      test(`16.13: ${name}, ${key} joins nothing`, async () => {
        await expectEdit({
          stored,
          place,
          action,
          write: null,
          source:
            "ruled, not built at the carry: check 5, 16.13; T14.7, T14.14",
        });
      });
    }
  }
  test("16.13 control: a leading line break joins as the twin does", async () => {
    await expectEdit({
      stored: `${CODE}<p><br>T1w</p>`,
      place: beside("linebreak", "before"),
      action: backspace,
      write: "<pre><code>C0w\nT1w</code></pre>",
      source: "check 5, 16.13 (measured at 451f20f04 and the head)",
    });
  });

  // T59.2 (acceptance check, defect 4): T33.3's "Where that child leads,
  // nothing joins (16.13)" excepts no heading: Backspace and its word and
  // line forms at the start of a heading led by an image or a link, after
  // a code block, join nothing, write nothing and fire no onChange
  const HEADING_REFUSED: ReadonlyArray<readonly [string, string, Step]> = [
    [
      "an image leads a heading that starts an item",
      LI(`${CODE}<h3>${IMG}X0w</h3>T8w`),
      beside("cms-image", "before"),
    ],
    [
      "an image leads a heading after a line",
      LI(`T9w${CODE}<h3>${IMG}X0w</h3>T8w`),
      beside("cms-image", "before"),
    ],
    [
      "a link leads a heading in an item, the caret before it",
      LI(`${CODE}<h3>${LINK}X0w</h3>T8w`),
      beside("link", "before"),
    ],
    [
      "a link leads a heading in an item, the caret at its text's start",
      LI(`${CODE}<h3>${LINK}X0w</h3>T8w`),
      at("L1w", 0),
    ],
    [
      "a link leads a heading after a line, the caret before it",
      LI(`T9w${CODE}<h3>${LINK}X0w</h3>T8w`),
      beside("link", "before"),
    ],
    [
      "ordinary content, an image leads a heading",
      `${CODE}<h3>${IMG}X0w</h3><p>E9w</p>`,
      beside("cms-image", "before"),
    ],
    [
      "ordinary content, a link leads a heading, the caret before it",
      `${CODE}<h3>${LINK}X0w</h3><p>E9w</p>`,
      beside("link", "before"),
    ],
    [
      "ordinary content, a link leads a heading, the caret at its text's start",
      `${CODE}<h3>${LINK}X0w</h3><p>E9w</p>`,
      at("L1w", 0),
    ],
  ];
  for (const [name, stored, place] of HEADING_REFUSED) {
    for (const [key, action] of [
      ["Backspace", backspace],
      ["Ctrl+Backspace", wordBack],
      ["lineBack", lineBack],
    ] as const) {
      test(`T59.2: ${name}, after a code block, ${key} joins nothing`, async () => {
        await expectEdit({
          stored,
          place,
          action,
          write: null,
          source: "T59.2, T33.3, 16.13; T14.7",
        });
      });
    }
  }

  // T59 defect 5: Backspace at Zw@0 inside a link that leads a heading at
  // the start of the content changes nothing: no onChange and no undo
  // step, as the base (D1, D7; T42.1: the update dirties no node)
  const LINK_START = `<a href="https://example.org/l">Zw</a>`;
  const BOLD_LINK_START = `<a href="https://example.org/l"><strong>Zw</strong></a>`;
  const HEADING_START: ReadonlyArray<readonly [string, string]> = [
    [
      "a link leads a heading in the first item",
      `<ul><li><h3>${LINK_START}X0w</h3>T8w</li><li>Nw</li></ul>`,
    ],
    [
      "a bold link leads a heading in the first item",
      `<ul><li><h3>${BOLD_LINK_START}X0w</h3>T8w</li><li>Nw</li></ul>`,
    ],
    [
      "ordinary content, a link leads the first heading",
      `<h3>${LINK_START}X0w</h3><p>E9w</p>`,
    ],
    [
      "ordinary content, a bold link leads the first heading",
      `<h3>${BOLD_LINK_START}X0w</h3><p>E9w</p>`,
    ],
  ];
  for (const [name, stored] of HEADING_START) {
    test(`T59 defect 5: ${name}, Backspace at the link's text start changes nothing`, async () => {
      await expectEdit({
        stored,
        place: at("Zw", 0),
        action: backspace,
        write: null,
        caret: "text:Zw@0",
        source: "T59 defect 5; D1, D7; T42.1",
      });
    });
  }

  // T33.3 (P14-2): a join into a code block carries what the block can
  // hold up to the first child it cannot hold; from that child on, the
  // rest stays behind (a paragraph after the code block at the root, a
  // line after it in an item). The image cells are both builds' write;
  // the link cells keep the link and its address behind
  const ADDRESS = `<a href="https://example.org/">Lw</a>`;
  const JOINS: ReadonlyArray<readonly [string, string, string, boolean]> = [
    [
      "an image later in a paragraph stays behind",
      `${CODE}<p>T1w${IMG}</p>`,
      "<pre><code>C0wT1w</code></pre><p><img /></p>",
      false,
    ],
    [
      "an image later in a line stays behind",
      LI(`${CODE}T1w${IMG}`),
      W("<li><pre><code>C0wT1w</code></pre><img /></li>"),
      false,
    ],
    [
      "a link later in a paragraph stays behind with its address",
      `${CODE}<p>T1w${ADDRESS}</p>`,
      "<pre><code>C0wT1w</code></pre><p><a>Lw</a></p>",
      true,
    ],
    [
      "a link later in a line stays behind with its address",
      LI(`${CODE}T1w${ADDRESS}`),
      W("<li><pre><code>C0wT1w</code></pre><a>Lw</a></li>"),
      true,
    ],
    [
      "the text after the link stays behind with it",
      `${CODE}<p>T1w${ADDRESS}T2w</p>`,
      "<pre><code>C0wT1w</code></pre><p><a>Lw</a>T2w</p>",
      true,
    ],
    // T34.1 (P14-10): from a quote's first paragraph, the rest stays in
    // the quote
    [
      "a link later in a quote's paragraph stays in the quote",
      `${CODE}<blockquote><p>T1w${ADDRESS}</p></blockquote>`,
      "<pre><code>C0wT1w</code></pre><blockquote><p><a>Lw</a></p></blockquote>",
      true,
    ],
    [
      "an image later in a quote's paragraph stays in the quote",
      `${CODE}<blockquote><p>T1w${IMG}</p></blockquote>`,
      "<pre><code>C0wT1w</code></pre><blockquote><p><img /></p></blockquote>",
      false,
    ],
    [
      "a link later in a quote's paragraph in an item stays in the quote",
      LI(`${CODE}<blockquote><p>T1w${ADDRESS}</p></blockquote>`),
      W(
        "<li><pre><code>C0wT1w</code></pre><blockquote><p><a>Lw</a></p></blockquote></li>"
      ),
      true,
    ],
    [
      "an image later in a quote's paragraph in an item stays in the quote",
      LI(`${CODE}<blockquote><p>T1w${IMG}</p></blockquote>`),
      W(
        "<li><pre><code>C0wT1w</code></pre><blockquote><p><img /></p></blockquote></li>"
      ),
      false,
    ],
  ];
  for (const [name, stored, write, link] of JOINS) {
    for (const [key, action] of [
      ["Backspace", backspace],
      ["Ctrl+Backspace", wordBack],
      ["lineBack", lineBack],
    ] as const) {
      test(`T33.3: ${name}, ${key}`, async () => {
        await expectEdit({
          stored,
          place: at("T1w", 0),
          action,
          writeMatches: (written) => {
            expect(short(written), "write").toBe(write);
            if (link) {
              expect(written, "the link's address").toContain(
                'href="https://example.org/"'
              );
            }
          },
          caret: "text:C0wT1w@3",
          source: "T33.3 (P14-2), 16.13",
        });
      });
    }
  }

  // T64.1: T33.3's carry applies to a heading: what the code block cannot
  // hold stays behind in the heading, at the root and in an item
  const HEADING_JOINS: ReadonlyArray<
    readonly [string, string, string, boolean]
  > = [
    [
      "a link later in a heading stays behind in the heading",
      `${CODE}<h3>T1w${ADDRESS}</h3>`,
      "<pre><code>C0wT1w</code></pre><h3><a>Lw</a></h3>",
      true,
    ],
    [
      "an image later in a heading stays behind in the heading",
      `${CODE}<h3>T1w${IMG}</h3>`,
      "<pre><code>C0wT1w</code></pre><h3><img /></h3>",
      false,
    ],
    [
      "a link later in a heading in an item stays behind in the heading",
      LI(`${CODE}<h3>T1w${ADDRESS}</h3>`),
      W("<li><pre><code>C0wT1w</code></pre><h3><a>Lw</a></h3></li>"),
      true,
    ],
    [
      "an image later in a heading in an item stays behind in the heading",
      LI(`${CODE}<h3>T1w${IMG}</h3>`),
      W("<li><pre><code>C0wT1w</code></pre><h3><img /></h3></li>"),
      false,
    ],
  ];
  for (const [name, stored, write, link] of HEADING_JOINS) {
    for (const [key, action] of [
      ["Backspace", backspace],
      ["Ctrl+Backspace", wordBack],
      ["lineBack", lineBack],
    ] as const) {
      test(`T64.1: ${name}, ${key}`, async () => {
        await expectEdit({
          stored,
          place: at("T1w", 0),
          action,
          writeMatches: (written) => {
            expect(short(written), "write").toBe(write);
            if (link) {
              expect(written, "the link's address").toContain(
                'href="https://example.org/"'
              );
            }
          },
          caret: "text:C0wT1w@3",
          source: "T64.1, T33.3 (P14-2), T34.1",
        });
      });
    }
  }

  /** The write of `stored` at `place` by `key`, as the build gives it. */
  const writeOf = async (stored: string, place: Step, key: Step) =>
    (await recordEdit({ stored, place, action: key })).write;

  const EQUALS: ReadonlyArray<
    readonly [string, string, Step, Step, Step, string]
  > = [
    [
      "15.6: Ctrl+Backspace after a line break, just before an image, is Backspace",
      LI(`T0w<br>${IMG}T2w`),
      itemPoint(1, 2),
      wordBack,
      backspace,
      "check 4, 15.6",
    ],
    [
      "15.6: lineBack after a line break, just before an image, is Backspace",
      LI(`T0w<br>${IMG}T2w`),
      itemPoint(1, 2),
      lineBack,
      backspace,
      "check 4, 15.6",
    ],
    [
      "15.6: at a line's start after a block, the word form is the character form",
      LI(`<h3>${IMG}</h3>T1w`),
      at("T1w", 0),
      wordBack,
      backspace,
      "check 4, 15.6 (T10.3)",
    ],
    [
      "15.6: at a line's end before a block, the word form is the character form (Delete mirror)",
      LI(`T0w<h3>${IMG}</h3>`),
      at("T0w"),
      wordForward,
      del,
      "check 4, 15.6 (T10.3)",
    ],
  ];
  for (const [name, stored, place, action, key, source] of EQUALS) {
    test(name, async () => {
      const write = await writeOf(stored, place, key);
      await expectEdit({ stored, place, action, write, source });
    });
  }
});

describe("T13.3: the join of a link-led line is its own undo step (16.27)", () => {
  const stored = LI(
    `<blockquote><p>Q0w</p></blockquote><a href="https://example.org/">A1w</a>x`
  );
  const write = W("<li><blockquote><p>Q0w<a>A1w</a>x</p></blockquote></li>");
  const href = (written: string) =>
    expect(written).toContain('href="https://example.org/"');
  test("T13.3: Backspace joins a link-led line into the quote before, one undo step", async () => {
    await expectEdit({
      stored,
      place: at("A1w", 0),
      action: backspace,
      write,
      source: "derived (D3 case 2); T13.3",
    });
  });
  test("T13.3: the same by the word form", async () => {
    await expectEdit({
      stored,
      place: at("A1w", 0),
      action: wordBack,
      write,
      source: "derived (D3 case 2); T13.3",
    });
  });
  for (const [name, key] of [
    ["Backspace", backspace],
    ["the word form", wordBack],
  ] as const) {
    test(`T13.3: the same after an earlier edit, ${name}`, async () => {
      const record = await expectEdit({
        stored,
        place: then(at("Pw"), letter, at("A1w", 0)),
        action: key,
        write: write.replace("<li>Pw</li>", "<li>Pwk</li>"),
        source: "derived (D3 case 2); T13.3",
      });
      expect(record.htmlBefore).toContain("<li>Pwk</li>");
    });
  }
  for (const [name, key] of [
    ["Backspace", backspace],
    ["the word form", wordBack],
  ] as const) {
    test(`T13.3: after an earlier edit, ${name}: a second undo removes the letter, redo reapplies the join`, async () => {
      const onChange = await mount(stored);
      await then(at("Pw"), letter)();
      const lettered = short(lastHtml(onChange));
      expect(lettered).toContain("<li>Pwk</li>");
      await at("A1w", 0)();
      await key();
      const joined = short(lastHtml(onChange));
      await keys("{Control>}z{/Control}")();
      expect(short(lastHtml(onChange))).toBe(lettered);
      await keys("{Control>}z{/Control}")();
      expect(short(lastHtml(onChange))).toBe(
        lettered.replace("<li>Pwk</li>", "<li>Pw</li>")
      );
      await keys("{Control>}y{/Control}")();
      await keys("{Control>}y{/Control}")();
      expect(short(lastHtml(onChange))).toBe(joined);
      expect(joined).toBe(write.replace("<li>Pw</li>", "<li>Pwk</li>"));
    });
  }
  test("T13.3: the joined link keeps its address", async () => {
    await expectEdit({
      stored,
      place: at("A1w", 0),
      action: backspace,
      writeMatches: href,
      source: "T13.3",
    });
  });
  // T55.2 (P26-1): a link with no text after it on its line; Lexical's own
  // delete leaves one dirty leaf unchanged, and the history plugin merges
  // the commit into the entry before
  {
    const stored = LI(
      `<blockquote><p>Q0w</p></blockquote><a href="https://example.org/">Lw</a>`
    );
    const write = W("<li><blockquote><p>Q0w<a>Lw</a></p></blockquote></li>");
    for (const [pn, place] of [
      ["Lw@0", at("Lw", 0)],
      ["el1", itemPoint(1, 1)],
    ] as const) {
      for (const [kn, key] of [
        ["Backspace", backspace],
        ["the word form", wordBack],
      ] as const) {
        test(`T55: ${kn} at ${pn}`, async () => {
          await expectEdit({
            stored,
            place,
            action: key,
            write,
            source: "T13.3, P26-1",
          });
        });
        test(`T55: ${kn} at ${pn}, after an earlier edit`, async () => {
          const record = await expectEdit({
            stored,
            place: then(at("Pw"), letter, place),
            action: key,
            write: write.replace("<li>Pw</li>", "<li>Pwk</li>"),
            source: "T13.3, P26-1",
          });
          expect(record.htmlBefore).toContain("<li>Pwk</li>");
        });
      }
    }
  }
  test("T55: three letters typed are one undo step", async () => {
    const onChange = await mount(stored);
    await at("Pw")();
    const valueBefore = short(exportRichTextHtml(editorOf()!));
    const depth = undoDepth().undo;
    await keys("abc")();
    expect(short(lastHtml(onChange))).toContain("<li>Pwabc</li>");
    expect(undoDepth().undo, "one undo step").toBe(depth + 1);
    await keys("{Control>}z{/Control}")();
    expect(short(lastHtml(onChange))).toBe(valueBefore);
  });
});

describe("T58.3: P26-1's ordinary twins, the join of a link-only paragraph is its own undo step", () => {
  const link = `<a href="https://example.org/">Lw</a>`;
  for (const [name, stored, write] of [
    ["after a paragraph", `<p>Pw</p><p>${link}</p>`, "<p>Pw<a>Lw</a></p>"],
    [
      "after a root quote",
      `<blockquote><p>Q0w</p></blockquote><p>${link}</p>`,
      "<blockquote><p>Q0w<a>Lw</a></p></blockquote>",
    ],
  ] as const) {
    for (const [kn, key] of [
      ["Backspace", backspace],
      ["the word form", wordBack],
    ] as const) {
      test(`T58.3: ${kn} at Lw@0 ${name}`, async () => {
        await expectEdit({
          stored,
          place: at("Lw", 0),
          action: key,
          write,
          source: "T58.3, P26-1",
        });
      });
    }
  }
});

describe("T60.2: ordinary edits whose undo step the line handlers took", () => {
  const link = (text: string) => `<a href="https://example.org/">${text}</a>`;
  for (const [name, stored, place, action, write] of [
    [
      "Backspace into a link-only heading",
      `<p>Pw</p><h2>${link("Lw")}</h2>`,
      at("Lw", 0),
      backspace,
      "<p>Pw<a>Lw</a></p>",
    ],
    [
      "Backspace into a quote's second paragraph",
      `<blockquote><p>Q0w</p><p>${link("Lw")}</p></blockquote>`,
      at("Lw", 0),
      backspace,
      "<blockquote><p>Q0w<a>Lw</a></p></blockquote>",
    ],
    [
      "Backspace into a list item",
      `<ul><li>Pw</li><li>${link("Lw")}</li></ul>`,
      at("Lw", 0),
      backspace,
      "<ul><li>Pw<a>Lw</a></li></ul>",
    ],
    [
      "Backspace at the second of two link-only paragraphs",
      `<p>${link("Kw")}</p><p>${link("Lw")}</p>`,
      at("Lw", 0),
      backspace,
      "<p><a>Kw</a><a>Lw</a></p>",
    ],
    [
      "Delete at a link's end after text, before a block that starts with a link",
      `<p>Pw${link("Lw")}</p><p>${link("Mw")}</p>`,
      at("Lw", 2),
      del,
      "<p>Pw<a>Lw</a><a>Mw</a></p>",
    ],
    [
      "Delete at a link-only paragraph's end, before a block that starts with a link",
      `<p>${link("Lw")}</p><p>${link("Mw")}</p>`,
      at("Lw", 2),
      del,
      "<p><a>Lw</a><a>Mw</a></p>",
    ],
    [
      "control: a join that also moves plain text",
      `<p>Pw</p><p>${link("Lw")}x</p>`,
      at("Lw", 0),
      backspace,
      "<p>Pw<a>Lw</a>x</p>",
    ],
    [
      "control: a join led by an image",
      `<p>Pw</p><p>${IMG}Tw</p>`,
      beside("cms-image", "before"),
      backspace,
      "<p>Pw<img />Tw</p>",
    ],
  ] as const) {
    test(`T60.2: ${name}`, async () => {
      await expectEdit({
        stored,
        place,
        action,
        write,
        source: "T60.2, P26-1",
      });
    });
  }
});

type FixtureCell = {
  write: string | null;
  calls: number;
  caret: string;
  typed?: string;
};
const KEY_CHANGES_NOTHING = keyChangesNothingJson as Record<
  string,
  FixtureCell
>;

/** Each edge child as a write names it (`short`), for the twin's put back. */
const SHORT_CHILD: Record<string, string> = {
  img: "<img />",
  br: "<br />",
  linkOut: "<a>Zw</a>",
  linkIn: "<a>Zw</a>",
  code: "<code>Zw</code>",
  codeIn: "<code>Zw</code>",
  linkBold: "<a><b><strong>Zw</strong></b></a>",
  boldLink: "<a><b><strong>Zw</strong></b></a>",
};

/**
 * A control's write: its fixture cell's, except where the head's write
 * there differs from the twin's with the child put back, which F2 names
 * (D1's exception; check 3's edge-child rule: a child at a block's edge
 * acts as a word in its place; check 5, 16.10). Each such cell is listed
 * by `namedByF2` below.
 */
const controlWrite = (cell: { child: string; twin: string; id: string }) => {
  const twin = KEY_CHANGES_NOTHING[cell.twin];
  const base = KEY_CHANGES_NOTHING[cell.id];
  if (cell.child === "twin" || twin.write === null) {
    return { write: base.write, calls: base.calls, namedByF2: false };
  }
  const put = twin.write.replaceAll("Zw", SHORT_CHILD[cell.child]);
  return { write: put, calls: twin.calls, namedByF2: put !== base.write };
};

/**
 * R2's U8 (K6, K7 at the root): Delete at a root quote's end and Backspace
 * at its start, with a root rule beside the quote, remove the rule. It
 * governs these cells' 16.10 result (`<base>` writes nothing there).
 */
const isU8Cell = (id: string) =>
  /^(fwd\|R\|quote\|rule\|[^|]+\|del|bwd\|R\|quote\|rule\|[^|]+\|bs)$/.test(id);

describe("16.10: a key whose delete changes nothing writes nothing (T11.6, T15.8)", () => {
  for (const cell of keyChangesNothingCells) {
    const twin = KEY_CHANGES_NOTHING[cell.twin];
    const base = KEY_CHANGES_NOTHING[cell.id];
    if (isU8Cell(cell.id)) {
      test(`${cell.id}: U8, the rule beside the root quote goes`, async () => {
        await expectEdit({
          stored: cell.stored,
          place: cell.place,
          action: cell.action,
          // the stored value with its rule taken out, bold in a link written
          // as the field writes it (SHORT_CHILD)
          write: short(cell.stored)
            .replace("<hr />", "")
            .replace(
              /<a><strong>Zw<\/strong><\/a>|<strong><a>Zw<\/a><\/strong>/,
              SHORT_CHILD.linkBold
            ),
          source: "R2 U8; was check 5, 16.10",
        });
      });
      continue;
    }
    if (twin.calls === 0) {
      test(`${cell.id}: none, as the twin`, async () => {
        let depth: ReturnType<typeof undoDepth> | undefined;
        await expectEdit({
          stored: cell.stored,
          place: cell.place,
          action: async () => {
            depth = undoDepth();
            await cell.action();
            expect(undoDepth(), "no undo step").toEqual(depth);
          },
          write: null,
          source: "check 5, 16.10; B:base-key-changes-nothing",
        });
      });
      continue;
    }
    const expected = controlWrite(cell);
    const named = expected.namedByF2 ? " (F2: the twin's write)" : "";
    test(`${cell.id}: a control, as at the head${named}`, async () => {
      const record = await recordEdit(cell, { short: true });
      expect({ write: record.write, calls: record.calls }).toEqual({
        write: expected.write,
        calls: expected.calls,
      });
      if (expected.namedByF2 === false) {
        expect(base.write).toBe(expected.write);
      }
    });
  }
});

/** Task 22's unreached shapes `d2 TR` and `d7 TR`. */
const D2_TR =
  "<ul><li>Aw<ul><li>Pw</li><li>T0w<hr></li><li>Nw</li></ul></li></ul>";
const D7_TR = [6, 5, 4, 3, 2, 1].reduce(
  (inner, level) => `<ul><li>A${level}w${inner}</li></ul>`,
  "<ul><li>T0w<hr></li></ul>"
);

describe("T45.3: an empty caret line after a rule at the content's end (D7, T14.14)", () => {
  const SHAPES: ReadonlyArray<readonly [string, string]> = [
    ["depth 1", WN("<li>T0w<hr></li>")],
    ["depth 7", D7_TR],
  ];
  const FORMS: ReadonlyArray<readonly [string, Step]> = [
    ["Delete", del],
    ["Ctrl+Delete", wordForward],
    ["lineForward", lineForward],
  ];
  for (const [depth, stored] of SHAPES) {
    for (const [key, action] of FORMS) {
      test(`an empty caret line after a rule at the content's end: Delete and its word and line forms change nothing (${depth}, ${key})`, async () => {
        let depthBefore: ReturnType<typeof undoDepth> | undefined;
        await expectEdit({
          stored,
          place: containerPoint("T0w", 2),
          action: async () => {
            depthBefore = undoDepth();
            await action();
            expect(undoDepth(), "no undo step").toEqual(depthBefore);
          },
          write: null,
          caret: "element:listitem@2",
          typed: short(stored.replace("<hr>", "<hr>k")),
          source: "T45.3; D7; T14.14",
        });
      });
    }
  }
});

/** The empty first line of the first item before a rule, at the content's start, at depth 7. */
const D7_FIRST = [1, 2, 3, 4, 5, 6].reduce(
  (inner) => `<ul><li>${inner}</li></ul>`,
  "<ul><li><hr>T1w</li><li>Nw</li></ul>"
);

describe("T47.3: the backward word and line forms at an empty line at the content's start (M-g1)", () => {
  const SHAPES: ReadonlyArray<readonly [string, string, number]> = [
    ["depth 1", "<ul><li><hr>T1w</li><li>Nw</li></ul>", 0],
    ["depth 7", D7_FIRST, 6],
  ];
  const FORMS: ReadonlyArray<readonly [string, Step]> = [
    ["Ctrl+Backspace", wordBack],
    ["lineBack", lineBack],
  ];
  for (const [depth, stored, item] of SHAPES) {
    for (const [key, action] of FORMS) {
      test(`the backward word and line forms at an empty first line at the content's start change nothing (${depth}, ${key})`, async () => {
        await expectEdit({
          stored,
          place: itemPoint(item, 0),
          action: async () => {
            const before = undoDepth();
            await action();
            expect(undoDepth(), "no undo step").toEqual(before);
          },
          write: null,
          caret: "element:listitem@0",
          typed: stored.replace("<hr>", "k<hr />"),
          source: "T47.3 (M-g1); D7, T45.3",
        });
      });
    }
  }
});

describe("T45.7: Backspace in an empty line after a rule in a nested item (5.3, 5.8)", () => {
  const CELLS: ReadonlyArray<readonly [string, string, string]> = [
    ["d2", D2_TR, short(D2_TR.replace("<hr>", ""))],
    ["d7", D7_TR, short(D7_TR.replace("<hr>", ""))],
  ];
  for (const [depth, stored, write] of CELLS) {
    test(`Backspace in an empty line after a rule in a nested item removes the rule (${depth})`, async () => {
      await expectEdit({
        stored,
        place: containerPoint("T0w", 2),
        action: backspace,
        write,
        caret: "text:T0w@3",
        typed: write.replace("T0w", "T0wk"),
        source: "T45.7; spec 5.3, 5.8",
      });
    });
  }

  test("control: Backspace at the start of a nested item's first line still outdents", async () => {
    const indentOfT0w = () =>
      editorOf()!
        .getEditorState()
        .read(() => {
          const item = $dfs().find(
            ({ node }) =>
              $isListItemNode(node) && node.getTextContent().startsWith("T0w")
          )?.node;
          return $isListItemNode(item) ? item.getIndent() : -1;
        });
    const onChange = await mount(D2_TR);
    await at("T0w", 0)();
    expect(indentOfT0w(), "the item's depth before").toBe(1);
    onChange.mockClear();
    await backspace();
    expect(onChange, "one onChange").toHaveBeenCalledTimes(1);
    expect(indentOfT0w(), "the item outdented").toBe(0);
    expect(short(lastHtml(onChange)), "the rule stays").toContain("T0w<hr />");
  });
});

/** T88: an item of a list at depth 7 around `middle`. */
const d7 = (middle: string) =>
  [6, 5, 4, 3, 2, 1].reduce(
    (inner, level) => `<ul><li>A${level}w${inner}</li></ul>`,
    `<ul><li>${middle}</li></ul>`
  );

describe("T88: Delete before a line break that ends a line before a block (D3's fourth case from the line's side)", () => {
  // each row's twin, <p>T0w<br></p> before the same block, removes only
  // the break at both builds (T88.3's measurement)
  const CELLS: ReadonlyArray<
    readonly [name: string, stored: string, write: string, form: Step]
  > = [
    [
      "TBQ, Delete",
      LI("T0w<br><blockquote><p>Q2w</p></blockquote>"),
      LI("T0w<blockquote><p>Q2w</p></blockquote>"),
      del,
    ],
    [
      "TBC, Delete",
      LI("T0w<br><pre><code>C2w</code></pre>"),
      LI("T0w<pre><code>C2w</code></pre>"),
      del,
    ],
    ["TBH, Delete", LI("T0w<br><h3>H2w</h3>"), LI("T0w<h3>H2w</h3>"), del],
    [
      "TBQ at depth 2, Delete",
      "<ul><li>Aw<ul><li>Pw</li><li>T0w<br><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul></li></ul>",
      "<ul><li>Aw<ul><li>Pw</li><li>T0w<blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul></li></ul>",
      del,
    ],
    [
      "TBH in an ordered list, Delete",
      "<ol><li>Pw</li><li>T0w<br><h3>H2w</h3></li><li>Nw</li></ol>",
      "<ol><li>Pw</li><li>T0w<h3>H2w</h3></li><li>Nw</li></ol>",
      del,
    ],
    [
      "TBC at depth 7, Delete",
      d7("T0w<br><pre><code>C2w</code></pre>"),
      d7("T0w<pre><code>C2w</code></pre>"),
      del,
    ],
    [
      "TBQ, Ctrl+Delete",
      LI("T0w<br><blockquote><p>Q2w</p></blockquote>"),
      LI("T0w<blockquote><p>Q2w</p></blockquote>"),
      wordForward,
    ],
    [
      "TBC, Ctrl+Delete",
      LI("T0w<br><pre><code>C2w</code></pre>"),
      LI("T0w<pre><code>C2w</code></pre>"),
      wordForward,
    ],
    [
      "TBH, Ctrl+Delete",
      LI("T0w<br><h3>H2w</h3>"),
      LI("T0w<h3>H2w</h3>"),
      wordForward,
    ],
    [
      "before a rule, Ctrl+Delete",
      LI("T0w<br><hr>"),
      LI("T0w<hr />"),
      wordForward,
    ],
    [
      "before a rule that text follows, Ctrl+Delete",
      LI("T0w<br><hr>T3w"),
      LI("T0w<hr />T3w"),
      wordForward,
    ],
  ];
  for (const [name, stored, write, form] of CELLS) {
    test(`${name}: only the break goes, the letter after lands in T0w`, async () => {
      await expectEdit({
        stored,
        place: at("T0w"),
        action: form,
        write,
        caret: "text:T0w@3",
        typed: write.replace("T0w", "T0wk"),
        source: "rulings T88.1, T88.2; D3's fourth case",
      });
    });
  }

  for (const [key, form] of [
    ["Delete", del],
    ["Ctrl+Delete", wordForward],
  ] as const) {
    test(`a lined root quote, ${key}: only the break goes`, async () => {
      await expectEdit({
        stored: "<blockquote>X0w<br><p>X1w</p></blockquote>",
        place: at("X0w"),
        action: form,
        write: "<blockquote>X0w<p>X1w</p></blockquote>",
        caret: "text:X0w@3",
        typed: "<blockquote>X0wk<p>X1w</p></blockquote>",
        source: "rulings T88.3; the twin is a quote of two paragraphs",
      });
    });
  }

  test("TBQ, Delete after ArrowLeft from Q2w@0 (the element point before the break, T88.6)", async () => {
    await expectEdit({
      stored: LI("T0w<br><blockquote><p>Q2w</p></blockquote>"),
      place: then(at("Q2w", 0), keys("{ArrowLeft}")),
      action: del,
      write: LI("T0w<blockquote><p>Q2w</p></blockquote>"),
      typed: LI("T0wk<blockquote><p>Q2w</p></blockquote>"),
      source: "rulings T88.6",
    });
  });

  test("TBQ, a second Delete meets the quote at the line's end (D3's third case)", async () => {
    const onChange = await mount(
      LI("T0w<br><blockquote><p>Q2w</p></blockquote>")
    );
    await at("T0w")();
    await del();
    expect(short(lastHtml(onChange)), "the first Delete").toBe(
      LI("T0w<blockquote><p>Q2w</p></blockquote>")
    );
    await del();
    expect(short(lastHtml(onChange)), "the second Delete").toBe(LI("T0wQ2w"));
    expect(caretKey(), "caret").toBe("text:T0wQ2w@3");
  });

  describe("controls that do not change", () => {
    test("TBQ, the line form changes nothing, as in the twin", async () => {
      await expectEdit({
        stored: LI("T0w<br><blockquote><p>Q2w</p></blockquote>"),
        place: at("T0w"),
        action: lineForward,
        write: null,
        typed: LI("T0wk<br /><blockquote><p>Q2w</p></blockquote>"),
        source: "rulings T88.3's measurement",
      });
    });

    const BACK: ReadonlyArray<readonly [string, string, string]> = [
      ["TBQ", "<blockquote><p>Q2w</p></blockquote>", "Q2w"],
      ["TBC", "<pre><code>C2w</code></pre>", "C2w"],
      ["TBH", "<h3>H2w</h3>", "H2w"],
    ];
    for (const [name, block, word] of BACK) {
      test(`${name}, Backspace at the block's first text removes the break (D3's fourth case)`, async () => {
        await expectEdit({
          stored: LI(`T0w<br>${block}`),
          place: at(word, 0),
          action: backspace,
          write: LI(`T0w${block}`),
          caret: `text:${word}@0`,
          typed: LI(`T0w${block.replace(word, `k${word}`)}`),
          source: "D3's fourth case",
        });
      });
    }

    test("TCT, Delete at the line's end with no break before the block (D3's third case)", async () => {
      await expectEdit({
        stored: LI("T0w<pre><code>C1w</code></pre>T2w"),
        place: at("T0w"),
        action: del,
        write: LI("T0wC1w<br />T2w"),
        caret: "text:T0wC1w@3",
        source: "D3's third case",
      });
    });

    test("Delete before a break that text follows in the same line joins the text", async () => {
      await expectEdit({
        stored: LI("T0w<br>T1w<blockquote><p>Q2w</p></blockquote>"),
        place: at("T0w"),
        action: del,
        write: LI("T0wT1w<blockquote><p>Q2w</p></blockquote>"),
        caret: "text:T0wT1w@3",
        source: "measured: the base writes the same, and so does the twin",
      });
    });
  });
});
