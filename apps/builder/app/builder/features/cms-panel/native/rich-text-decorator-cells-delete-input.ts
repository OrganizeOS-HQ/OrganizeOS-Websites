// R2, Task 8: the cells of `rich-text-decorator-delete-input.test.tsx`.
// Each cell is an R1 test of Backspace or Delete by its real key (or Task
// 2's real-key record at `<base>`, `rich-text-decorator-base-6.json` on R2's
// plans branch, or Task 5's U8 cells), with that test's literals: a delete
// that arrives as `beforeinput` with no keydown expects the key's write,
// onChange count and undo (F11), and a forward delete removes one character
// (F10).
import {
  at,
  beside,
  containerPoint,
  IMG,
  itemPoint,
  keys,
  LI,
  nodeSelect,
  range,
  short,
  type Step,
  then,
  W,
  WJ,
  WN,
} from "./rich-text-line-test-kit";
import { keyChangesNothingCells } from "./rich-text-line-cells-key-changes-nothing";
import {
  PRESS_CELLS,
  ROOT_EDGE_CELLS,
} from "./rich-text-decorator-cells-edge-carets";

export type DeleteKey = "Backspace" | "Delete";

/** Where a cell's place leaves the selection, for a press on a rule. */
export type DeletePlace = Step | { pressRule: number };

export type DeleteCell = {
  /** The rule the key test pins. */
  rule: string;
  /** The key test's title (its file named in `source`). */
  name: string;
  source: string;
  stored: string;
  place: DeletePlace;
  key: DeleteKey;
  write: string | null;
  caret?: string;
  typed?: string;
  /** Also sent after a keydown the field does not prevent (Review focus 3). */
  arrival?: boolean;
};

const DELETES = "rich-text-line-deletes.test.tsx";
const BASE_6 = "Task 2's real key, rich-text-decorator-base-6.json";

const QR = LI("<blockquote><p>Q0w</p></blockquote><hr>");
const RQ = LI("<hr><blockquote><p>Q1w</p></blockquote>");
const RBQ = LI("<hr><br><blockquote><p>Q2w</p></blockquote>");
const QB = LI("<blockquote><p>Q0w</p></blockquote><br>");
const BQ = LI("<br><blockquote><p>Q1w</p></blockquote>");
const TR = LI("T0w<hr>");
const V12 =
  "<ul><li>X0w<blockquote><p>X1w</p><hr></blockquote></li><li>Nw</li></ul>";
const IMG_END = LI(`<blockquote><p>Q0w</p></blockquote>${IMG}`);
const D2 = (middle: string) =>
  `<ul><li>Aw<ul><li>Pw</li><li>${middle}</li><li>Nw</li></ul></li></ul>`;
const OUTDENTED = (middle: string) =>
  `<ul><li>Aw<ul><li>Pw</li></ul></li><li>${middle}<ul><li>Nw</li></ul></li></ul>`;
const D2_TR =
  "<ul><li>Aw<ul><li>Pw</li><li>T0w<hr></li><li>Nw</li></ul></li></ul>";
const D7_TR = [6, 5, 4, 3, 2, 1].reduce(
  (inner, level) => `<ul><li>A${level}w${inner}</li></ul>`,
  "<ul><li>T0w<hr></li></ul>"
);
const CODE = "<pre><code>C0w</code></pre>";
const LINK = `<a href="https://example.org/">L1w</a>`;

/** F10: the forward character delete, at `<base>` Lexical's line delete. */
const F10: DeleteCell[] = [
  {
    rule: "F10",
    name: "a caret in a word",
    source: BASE_6,
    stored: "<p>T0wT1w</p>",
    place: at("T0wT1w", 1),
    key: "Delete",
    write: "<p>TwT1w</p>",
    caret: "text:TwT1w@1",
    typed: "<p>TkwT1w</p>",
    arrival: true,
  },
  {
    rule: "F10",
    name: "a paragraph's end before a paragraph",
    source: BASE_6,
    stored: "<p>T0w</p><p>T1w</p>",
    place: at("T0w"),
    key: "Delete",
    write: "<p>T0wT1w</p>",
    caret: "text:T0wT1w@3",
    typed: "<p>T0wkT1w</p>",
    arrival: true,
  },
  {
    rule: "F10",
    name: "an item's end before a paragraph",
    source: BASE_6,
    stored: "<ul><li>Pw</li><li>Mw</li></ul><p>T1w</p>",
    place: at("Mw"),
    key: "Delete",
    write: "<ul><li>Pw</li><li>MwT1w</li></ul>",
    caret: "text:MwT1w@2",
  },
  {
    rule: "F10",
    name: "a paragraph's end before a root rule",
    source: BASE_6,
    stored: "<p>T0w</p><hr><p>T2w</p>",
    place: at("T0w"),
    key: "Delete",
    write: "<p>T0w</p><p>T2w</p>",
    caret: "text:T0w@3",
  },
  {
    rule: "F10",
    name: "a caret in a word, Backspace",
    source: BASE_6,
    stored: "<p>T0wT1w</p>",
    place: at("T0wT1w", 1),
    key: "Backspace",
    write: "<p>0wT1w</p>",
    caret: "text:0wT1w@0",
  },
  {
    rule: "F10",
    name: "a paragraph's start after a root rule, Backspace",
    source: BASE_6,
    stored: "<p>T0w</p><hr><p>T2w</p>",
    place: at("T2w", 0),
    key: "Backspace",
    write: "<p>T0w</p><p>T2w</p>",
    caret: "text:T2w@0",
  },
];

/** The outdent: Lexical's Backspace at the start of a nested item. */
const OUTDENT: DeleteCell[] = [
  {
    rule: "the outdent",
    name: "F11 outdent: a nested item's start",
    source: BASE_6,
    stored: "<ul><li>Pw<ul><li>Mw</li></ul></li></ul>",
    place: at("Mw", 0),
    key: "Backspace",
    write: "<ul><li>Pw</li><li>Mw</li></ul>",
    caret: "text:Mw@0",
    arrival: true,
  },
  ...(
    [
      ["d2 TRT, Backspace at T2w@0", "T0w<hr>T2w", "T2w", "T0w<hr />", "T2w"],
      [
        "d2 TQT, Backspace at T2w@0",
        "T0w<blockquote><p>Q1w</p></blockquote>T2w",
        "T2w",
        "T0w<blockquote><p>Q1w</p></blockquote>",
        "T2w",
      ],
      [
        "d2 T0w<br>T1w<hr>, Backspace at T1w@0",
        "T0w<br>T1w<hr>",
        "T1w",
        "T0w<br />",
        "T1w<hr />",
      ],
      [
        "ordinary content: a nested plain item T0w<br>T1w, Backspace at T1w@0",
        "T0w<br>T1w",
        "T1w",
        "T0w<br />",
        "T1w",
      ],
    ] as const
  ).map(
    ([name, middle, word, before, after]): DeleteCell => ({
      rule: "the outdent",
      name: `T49.1, the head's outdent: ${name}`,
      source: DELETES,
      stored: D2(middle),
      place: at(word, 0),
      key: "Backspace",
      write: OUTDENTED(`${before}${after}`),
      caret: `text:${word}@0`,
      typed: OUTDENTED(`${before}k${after}`),
    })
  ),
  ...(
    [
      ["d2", D2_TR],
      ["d7", D7_TR],
    ] as const
  ).map(([depth, stored]): DeleteCell => {
    const write = short(stored.replace("<hr>", ""));
    return {
      rule: "T45.7, the empty line's rule before the outdent",
      name: `T45.7: Backspace in an empty line after a rule in a nested item removes the rule (${depth})`,
      source: DELETES,
      stored,
      place: containerPoint("T0w", 2),
      key: "Backspace",
      write,
      caret: "text:T0w@3",
      typed: write.replace("T0w", "T0wk"),
      arrival: depth === "d2",
    };
  }),
];

/** The image removal: Backspace after an image, Delete before one. */
const IMAGE: DeleteCell[] = [
  {
    rule: "the image removal",
    name: "F11 image removal: a caret after an image",
    source: BASE_6,
    stored: `<p>T0w${IMG}T2w</p>`,
    place: at("T2w", 0),
    key: "Backspace",
    write: "<p>T0wT2w</p>",
    caret: "text:T0wT2w@3",
    arrival: true,
  },
  {
    rule: "the image removal",
    name: "F11: a caret before an image",
    source: BASE_6,
    stored: `<p>T0w${IMG}T2w</p>`,
    place: at("T0w"),
    key: "Delete",
    write: "<p>T0wT2w</p>",
    caret: "text:T0wT2w@3",
  },
  {
    rule: "the image removal",
    name: "a caret directly after an image that ends a lined item: Backspace removes the image",
    source: DELETES,
    stored: IMG_END,
    place: beside("cms-image", "after"),
    key: "Backspace",
    write: W("<li><blockquote><p>Q0w</p></blockquote></li>"),
  },
  {
    rule: "the image removal",
    name: "a caret directly after an image that ends a lined item: Delete joins the next item, the image stays",
    source: DELETES,
    stored: IMG_END,
    place: beside("cms-image", "after"),
    key: "Delete",
    write: WN("<li><blockquote><p>Q0w</p></blockquote><img />Nw</li>"),
  },
  {
    rule: "the image removal",
    name: "an image node-selected at a lined item's end, Backspace: the image goes",
    source: DELETES,
    stored: IMG_END,
    place: nodeSelect("cms-image"),
    key: "Backspace",
    write: W("<li><blockquote><p>Q0w</p></blockquote></li>"),
    typed: W("<li><blockquote><p>Q0wk</p></blockquote></li>"),
    arrival: true,
  },
  {
    rule: "the image removal",
    name: "an image node-selected at a lined item's end, Delete: the image goes, Nw stays its own item",
    source: DELETES,
    stored: IMG_END,
    place: nodeSelect("cms-image"),
    key: "Delete",
    write: W("<li><blockquote><p>Q0w</p></blockquote></li>"),
  },
];

/** 15.10: a range one press past a quote's end holds nothing. */
const NOTHING_HELD: DeleteCell[] = (["Backspace", "Delete"] as const).map(
  (key): DeleteCell => ({
    rule: "15.10, a range that holds nothing",
    name: `a delete that changes nothing fires no onChange and makes no undo step, and leaves nothing in the state: ${key}`,
    source: "rich-text-line-removal.test.tsx",
    stored: "<blockquote><p>Pw</p></blockquote><hr><p>Nw</p>",
    place: then(at("Pw"), keys("{Shift>}{ArrowRight}{/Shift}")),
    key,
    write: null,
    arrival: key === "Backspace",
  })
);

/** D9 in a lined container, and U8 at the root. */
const D9: DeleteCell[] = [
  {
    rule: "D9",
    name: "D9: Delete at a quote's end removes the rule after",
    source: DELETES,
    stored: QR,
    place: at("Q0w"),
    key: "Delete",
    write: W("<li><blockquote><p>Q0w</p></blockquote></li>"),
    arrival: true,
  },
  {
    rule: "D9",
    name: "D9: the same from QR@1",
    source: DELETES,
    stored: QR,
    place: itemPoint(1, 1),
    key: "Delete",
    write: W("<li><blockquote><p>Q0w</p></blockquote></li>"),
  },
  {
    rule: "D9",
    name: "D9: Backspace at a quote's start removes the rule before",
    source: DELETES,
    stored: RQ,
    place: at("Q1w", 0),
    key: "Backspace",
    write: W("<li><blockquote><p>Q1w</p></blockquote></li>"),
    arrival: true,
  },
  {
    rule: "D9",
    name: "D9: the same from RQ@1",
    source: DELETES,
    stored: RQ,
    place: itemPoint(1, 1),
    key: "Backspace",
    write: W("<li><blockquote><p>Q1w</p></blockquote></li>"),
  },
  {
    rule: "D9",
    name: "D9: a heading",
    source: DELETES,
    stored: LI("<h3>H0w</h3><hr>"),
    place: at("H0w"),
    key: "Delete",
    write: W("<li><h3>H0w</h3></li>"),
  },
  {
    rule: "D9",
    name: "D9: a code block",
    source: DELETES,
    stored: LI("<hr><pre><code>C1w</code></pre>"),
    place: at("C1w", 0),
    key: "Backspace",
    write: W("<li><pre><code>C1w</code></pre></li>"),
  },
  {
    rule: "D9",
    name: "D9 in a lined quote",
    source: DELETES,
    stored: "<blockquote>X0w<h3>H1w</h3><hr></blockquote>",
    place: at("H1w"),
    key: "Delete",
    write: "<blockquote>X0w<h3>H1w</h3></blockquote>",
  },
  {
    rule: "U8",
    name: "U8: a quote and a rule at the root, Delete at the quote's end removes the rule",
    source: DELETES,
    stored: "<blockquote><p>Q0w</p></blockquote><hr><p>Nw</p>",
    place: at("Q0w"),
    key: "Delete",
    write: "<blockquote><p>Q0w</p></blockquote><p>Nw</p>",
    arrival: true,
  },
  {
    rule: "U8",
    name: "a code block in a root quote after a root rule, Backspace at its start: U8, the rule goes",
    source: DELETES,
    stored: "<hr><blockquote><pre><code>C0w</code></pre></blockquote>",
    place: at("C0w", 0),
    key: "Backspace",
    write: "<blockquote><pre><code>C0w</code></pre></blockquote>",
    caret: "text:C0w@0",
    arrival: true,
  },
  ...ROOT_EDGE_CELLS.map(
    (cell): DeleteCell => ({
      rule: "U8",
      name: `${cell.key}, ${cell.name}`,
      source: "rich-text-decorator-edge-carets.test.tsx",
      stored: cell.stored,
      place: at(cell.word, cell.offset),
      key: cell.key,
      write: cell.write,
      caret: cell.caret,
    })
  ),
];

/** Each edge child as a write names it, as R1's 16.10 cells write it. */
const SHORT_CHILD: Record<string, string> = {
  linkBold: "<a><b><strong>Zw</strong></b></a>",
};

/** 16.10's cells that U8 decides: a root quote's edge beside a root rule. */
const U8_QUOTE: DeleteCell[] = keyChangesNothingCells
  .filter(({ id }) =>
    /^(fwd\|R\|quote\|rule\|[^|]+\|del|bwd\|R\|quote\|rule\|[^|]+\|bs)$/.test(
      id
    )
  )
  .map(
    (cell): DeleteCell => ({
      rule: "U8",
      name: `${cell.id}: U8, the rule beside the root quote goes`,
      source: DELETES,
      stored: cell.stored,
      place: cell.place,
      key: cell.id.endsWith("|del") ? "Delete" : "Backspace",
      write: short(cell.stored)
        .replace("<hr />", "")
        .replace(
          /<a><strong>Zw<\/strong><\/a>|<strong><a>Zw<\/a><\/strong>/,
          SHORT_CHILD.linkBold
        ),
    })
  );

/** R1's deletes at a resolved caret: D3, D5, KS1 to KS4, V12, 5.3, 5.7. */
const RESOLVED: DeleteCell[] = [
  {
    rule: "the delete precedence (5.8)",
    name: "the empty line's rule runs before Lexical's join",
    source: DELETES,
    stored: LI("T0w<hr>"),
    place: itemPoint(1, 2),
    key: "Backspace",
    write: W("<li>T0w</li>"),
    arrival: true,
  },
  {
    rule: "the delete precedence (5.8)",
    name: "the line break at a block's edge runs before Lexical's merge",
    source: DELETES,
    stored: QB,
    place: at("Q0w"),
    key: "Delete",
    write: W("<li><blockquote><p>Q0w</p></blockquote></li>"),
    arrival: true,
  },
  {
    rule: "the delete precedence (5.8)",
    name: "the item-start join runs before Lexical's delete",
    source: DELETES,
    stored: V12,
    place: at("Nw", 0),
    key: "Backspace",
    write: "<ul><li>X0w<blockquote><p>X1w</p></blockquote>Nw</li></ul>",
  },
  {
    rule: "D3",
    name: "D3 fourth case: RBQ Backspace",
    source: DELETES,
    stored: RBQ,
    place: at("Q2w", 0),
    key: "Backspace",
    write: W("<li><hr /><blockquote><p>Q2w</p></blockquote></li>"),
  },
  {
    rule: "D3",
    name: "QBQ Backspace",
    source: DELETES,
    stored: LI(
      "<blockquote><p>Q0w</p></blockquote><br><blockquote><p>Q2w</p></blockquote>"
    ),
    place: at("Q2w", 0),
    key: "Backspace",
    write: W(
      "<li><blockquote><p>Q0w</p></blockquote><blockquote><p>Q2w</p></blockquote></li>"
    ),
  },
  {
    rule: "D3",
    name: "BQB Backspace",
    source: DELETES,
    stored: LI("<br><blockquote><p>Q1w</p></blockquote><br>"),
    place: at("Q1w", 0),
    key: "Backspace",
    write: W("<li><blockquote><p>Q1w</p></blockquote><br /></li>"),
  },
  {
    rule: "D3",
    name: "QBT Delete",
    source: DELETES,
    stored: LI("<blockquote><p>Q0w</p></blockquote><br>T2w"),
    place: at("Q0w"),
    key: "Delete",
    write: W("<li><blockquote><p>Q0w</p></blockquote>T2w</li>"),
  },
  {
    rule: "D3",
    name: "HB Delete",
    source: DELETES,
    stored: LI("<h3>H0w</h3><br>"),
    place: at("H0w"),
    key: "Delete",
    write: W("<li><h3>H0w</h3></li>"),
  },
  {
    rule: "D3",
    name: "BQ el1 Delete (round 9)",
    source: DELETES,
    stored: BQ,
    place: itemPoint(1, 1),
    key: "Delete",
    write: W("<li><br />Q1w</li>"),
    caret: "text:Q1w@0",
  },
  {
    rule: "D3",
    name: "BQ el1 Backspace removes the line break only",
    source: DELETES,
    stored: BQ,
    place: itemPoint(1, 1),
    key: "Backspace",
    write: W("<li><blockquote><p>Q1w</p></blockquote></li>"),
    caret: "element:listitem@0",
    typed: W("<li>k<blockquote><p>Q1w</p></blockquote></li>"),
  },
  {
    rule: "D3",
    name: "F11 line start after a break (D3)",
    source: BASE_6,
    stored: LI("T0w<br>T2w"),
    place: at("T2w", 0),
    key: "Backspace",
    write: "<ul><li>Pw</li><li>T0wT2w</li><li>Nw</li></ul>",
    caret: "text:T0wT2w@3",
  },
  {
    rule: "KS2",
    name: "KS2: BRT Backspace",
    source: DELETES,
    stored: LI("<br><hr>T2w"),
    place: at("T2w", 0),
    key: "Backspace",
    write: W("<li><br />T2w</li>"),
  },
  {
    rule: "KS3",
    name: "KS3: TR Nw@0 Backspace",
    source: DELETES,
    stored: TR,
    place: at("Nw", 0),
    key: "Backspace",
    write: WN("<li>T0wNw</li>"),
  },
  {
    rule: "KS3",
    name: "KS3: TQR Nw@0 Backspace",
    source: DELETES,
    stored: LI("T0w<blockquote><p>Q1w</p></blockquote><hr>"),
    place: at("Nw", 0),
    key: "Backspace",
    write: WN("<li>T0w<blockquote><p>Q1w</p></blockquote>Nw</li>"),
  },
  {
    rule: "KS3",
    name: "KS3: ol TR",
    source: DELETES,
    stored: "<ol><li>Pw</li><li>T0w<hr></li><li>Nw</li></ol>",
    place: at("Nw", 0),
    key: "Backspace",
    write: "<ol><li>Pw</li><li>T0wNw</li></ol>",
  },
  {
    rule: "FS3",
    name: "FS3: a range Backspace",
    source: DELETES,
    stored: TR,
    place: range("Pw", 1, "T0w", 2),
    key: "Backspace",
    write: "<ul><li>Pw<hr /></li><li>Nw</li></ul>",
    arrival: true,
  },
  {
    rule: "KS4",
    name: "KS4: depth 2 RT",
    source: DELETES,
    stored:
      "<ul><li>Aw<ul><li>Pw</li><li><hr>T1w</li><li>Nw</li></ul></li><li>Zw</li></ul>",
    place: at("T1w", 0),
    key: "Backspace",
    write:
      "<ul><li>Aw<ul><li>Pw</li></ul></li><li><hr />T1w<ul><li>Nw</li></ul></li><li>Zw</li></ul>",
  },
  {
    rule: "KS4",
    name: "KS4: depth 2 TRT",
    source: DELETES,
    stored:
      "<ul><li>Aw<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul></li><li>Zw</li></ul>",
    place: at("T2w", 0),
    key: "Backspace",
    write:
      "<ul><li>Aw<ul><li>Pw</li></ul></li><li>T0w<hr />T2w<ul><li>Nw</li></ul></li><li>Zw</li></ul>",
  },
  {
    rule: "map 1 group 9",
    name: "map 1 group 9: an item holding only a rule",
    source: DELETES,
    stored: "<ul><li><hr></li><li>Nw</li></ul>",
    place: at("Nw", 0),
    key: "Backspace",
    write: "<ul><li>Nw</li></ul>",
  },
  {
    rule: "5.5",
    name: "P1: Backspace at a quote that leads the first item",
    source: DELETES,
    stored: "<ul><li><blockquote><p>Q0w</p></blockquote>T1w</li></ul>",
    place: at("Q0w", 0),
    key: "Backspace",
    write: null,
    caret: "text:Q0w@0",
  },
  {
    rule: "5.5",
    name: "P4: the code form",
    source: DELETES,
    stored: "<ul><li><pre><code>C0w</code></pre>T1w</li></ul>",
    place: at("C0w", 0),
    key: "Backspace",
    write: "<ul><li>C0w<br />T1w</li></ul>",
    caret: "text:C0w@0",
  },
  {
    rule: "5.8",
    name: "Backspace at a nested first item's line",
    source: DELETES,
    stored: "<ul><li>Aw<ul><li>T0w<hr></li><li>Nw</li></ul></li></ul>",
    place: at("T0w", 0),
    key: "Backspace",
    write: "<ul><li>Aw</li><li>T0w<hr /><ul><li>Nw</li></ul></li></ul>",
    arrival: true,
  },
  {
    rule: "5.8",
    name: "Backspace at a top-level first item's line",
    source: DELETES,
    stored: "<ul><li>T0w<hr></li><li>Nw</li></ul>",
    place: at("T0w", 0),
    key: "Backspace",
    write: "<p>T0w</p><hr /><ul><li>Nw</li></ul>",
  },
  {
    rule: "5.8",
    name: "Backspace at a quote's first line",
    source: DELETES,
    stored: "<p>Pw</p><blockquote>X1w<hr></blockquote>",
    place: at("X1w", 0),
    key: "Backspace",
    write: "<p>PwX1w</p><hr />",
    caret: "text:PwX1w@2",
  },
  {
    rule: "5.8",
    name: "the same, a quote with a paragraph",
    source: DELETES,
    stored: "<p>Pw</p><blockquote>X1w<p>X2w</p></blockquote>",
    place: at("X1w", 0),
    key: "Backspace",
    write: "<p>PwX1w</p><p>X2w</p>",
    caret: "text:PwX1w@2",
  },
  {
    rule: "5.8",
    name: "a quote with a line break in its first line, Backspace",
    source: DELETES,
    stored: "<p>Pw</p><blockquote>X1w<br>X2w</blockquote>",
    place: at("X1w", 0),
    key: "Backspace",
    write: "<p>PwX1w<br />X2w</p>",
    caret: "text:PwX1w@2",
  },
  {
    rule: "the join that carries an item's rest",
    name: "F11 join that carries an item's rest",
    source: BASE_6,
    stored: LI("T0w<blockquote><p>Q1w</p></blockquote>T2w"),
    place: at("T0w", 0),
    key: "Backspace",
    write:
      "<ul><li>PwT0w<blockquote><p>Q1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    caret: "text:PwT0w@2",
    arrival: true,
  },
  {
    rule: "T88",
    name: "T88: TBQ, Delete: only the break goes, the letter after lands in T0w",
    source: DELETES,
    stored: LI("T0w<br><blockquote><p>Q2w</p></blockquote>"),
    place: at("T0w"),
    key: "Delete",
    write: LI("T0w<blockquote><p>Q2w</p></blockquote>"),
    caret: "text:T0w@3",
    typed: LI("T0wk<blockquote><p>Q2w</p></blockquote>"),
  },
  {
    rule: "T88",
    name: "T88: a lined root quote, Delete: only the break goes",
    source: DELETES,
    stored: "<blockquote>X0w<br><p>X1w</p></blockquote>",
    place: at("X0w"),
    key: "Delete",
    write: "<blockquote>X0w<p>X1w</p></blockquote>",
    caret: "text:X0w@3",
    typed: "<blockquote>X0wk<p>X1w</p></blockquote>",
  },
  {
    rule: "T88",
    name: "T88: TBQ, Delete after ArrowLeft from Q2w@0",
    source: DELETES,
    stored: LI("T0w<br><blockquote><p>Q2w</p></blockquote>"),
    place: then(at("Q2w", 0), keys("{ArrowLeft}")),
    key: "Delete",
    write: LI("T0w<blockquote><p>Q2w</p></blockquote>"),
    typed: LI("T0wk<blockquote><p>Q2w</p></blockquote>"),
  },
];

/** 5.3 and 5.7: Backspace and Delete at an empty line beside rules. */
const EMPTY_LINE: DeleteCell[] = (
  [
    ["TR@2", LI("T0w<hr>"), 2, W("<li>T0w</li>"), WN("<li>T0w<hr />Nw</li>")],
    ["RT@0", LI("<hr>T1w"), 0, WJ("<li>Pw<hr />T1w</li>"), W("<li>T1w</li>")],
    [
      "RR@0",
      LI("<hr><hr>"),
      0,
      WJ("<li>Pw<hr /><hr /></li>"),
      W("<li><hr /></li>"),
    ],
    ["RR@1", LI("<hr><hr>"), 1, W("<li><hr /></li>"), W("<li><hr /></li>")],
    [
      "RR@2",
      LI("<hr><hr>"),
      2,
      W("<li><hr /></li>"),
      WN("<li><hr /><hr />Nw</li>"),
    ],
  ] as const
).flatMap(([point, stored, offset, back, forward]) =>
  (
    [
      ["Backspace", back],
      ["Delete", forward],
    ] as const
  ).map(
    ([key, write]): DeleteCell => ({
      rule: "5.3, 5.7",
      name: `${point} ${key}`,
      source: DELETES,
      stored,
      place: itemPoint(1, offset),
      key,
      write,
      arrival: point === "RR@1",
    })
  )
);

/** 16.13: a backward delete into a code block that cannot hold the child. */
const REFUSED: DeleteCell[] = (
  [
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
      "ordinary content, a paragraph",
      `${CODE}<p>${IMG}T1w</p>`,
      beside("cms-image", "before"),
    ],
    [
      "a leading link, ordinary content",
      `${CODE}<p>${LINK}T1w</p>`,
      beside("link", "before"),
    ],
  ] as const
).map(
  ([name, stored, place], index): DeleteCell => ({
    rule: "16.13",
    name: `16.13: ${name}, Backspace joins nothing`,
    source: DELETES,
    stored,
    place,
    key: "Backspace",
    write: null,
    arrival: index === 2,
  })
);

/** A node-selected rule: the press, then Backspace or Delete. */
const SELECTED_RULE: DeleteCell[] = [
  ...PRESS_CELLS.map(
    (cell): DeleteCell => ({
      rule: "a node-selected rule",
      name: `a press selects the rule and Backspace removes it, ${cell.container}`,
      source: "rich-text-decorator-edge-carets.test.tsx",
      stored: cell.stored,
      place: { pressRule: 0 },
      key: "Backspace",
      write: cell.write,
      // lined RT: the point before T1w reads as the item's element point
      // or as T1w's start, by the key too; both are where the letter typed
      // next lands, which `typed` checks
      caret: cell.container === "lined RT" ? undefined : cell.caret,
      typed: cell.typed,
      arrival: cell.container === "lined QR",
    })
  ),
  ...(["Backspace", "Delete"] as const).flatMap((key): DeleteCell[] => [
    {
      rule: "a node-selected rule",
      name: `F11 rule node-selected, root, ${key}`,
      source: BASE_6,
      stored: "<p>T0w</p><hr><p>T2w</p>",
      place: { pressRule: 0 },
      key,
      write: "<p>T0w</p><p>T2w</p>",
      caret: "text:T0w@3",
      arrival: true,
    },
    {
      rule: "a node-selected rule",
      name: `F11 rule node-selected, lined TRT, ${key}`,
      source: BASE_6,
      stored: LI("T0w<hr>T2w"),
      place: { pressRule: 0 },
      key,
      write: "<ul><li>Pw</li><li>T0wT2w</li><li>Nw</li></ul>",
      caret: "text:T0wT2w@3",
    },
  ]),
];

/**
 * The tests whose result `<base>` already gives (run against `<base>`'s
 * shipped code), by title without the "control: " prefix.
 */
export const BASE_MEETS: ReadonlySet<string> = new Set([
  "15.10, a range that holds nothing: a delete that changes nothing fires no onChange and makes no undo step, and leaves nothing in the state: Backspace, deleteContentBackward after a keydown Unidentified 229",
  "15.10, a range that holds nothing: a delete that changes nothing fires no onChange and makes no undo step, and leaves nothing in the state: Backspace, deleteContentBackward as beforeinput, no keydown",
  "15.10, a range that holds nothing: a delete that changes nothing fires no onChange and makes no undo step, and leaves nothing in the state: Delete, deleteContentForward as beforeinput, no keydown",
  "16.13: 16.13: a leading link, ordinary content, Backspace joins nothing, deleteContentBackward as beforeinput, no keydown",
  "16.13: 16.13: before an image that starts a line, Backspace joins nothing, deleteContentBackward as beforeinput, no keydown",
  "16.13: 16.13: before an image that starts a quote, a code block before it, Backspace joins nothing, deleteContentBackward as beforeinput, no keydown",
  "16.13: 16.13: ordinary content, a paragraph, Backspace joins nothing, deleteContentBackward after a keydown Unidentified 229",
  "16.13: 16.13: ordinary content, a paragraph, Backspace joins nothing, deleteContentBackward as beforeinput, no keydown",
  "5.3, 5.7: RR@0 Backspace, deleteContentBackward as beforeinput, no keydown",
  "5.3, 5.7: RR@0 Delete, deleteContentForward as beforeinput, no keydown",
  "5.3, 5.7: RR@1 Backspace, deleteContentBackward after a keydown Unidentified 229",
  "5.3, 5.7: RR@1 Backspace, deleteContentBackward as beforeinput, no keydown",
  "5.3, 5.7: RR@1 Delete, deleteContentForward after a keydown Unidentified 229",
  "5.3, 5.7: RR@1 Delete, deleteContentForward as beforeinput, no keydown",
  "5.3, 5.7: RR@2 Backspace, deleteContentBackward as beforeinput, no keydown",
  "5.3, 5.7: RR@2 Delete, deleteContentForward as beforeinput, no keydown",
  "5.3, 5.7: RT@0 Backspace, deleteContentBackward as beforeinput, no keydown",
  "5.3, 5.7: RT@0 Delete, deleteContentForward as beforeinput, no keydown",
  "5.3, 5.7: TR@2 Backspace, deleteContentBackward as beforeinput, no keydown",
  "5.3, 5.7: TR@2 Delete, deleteContentForward as beforeinput, no keydown",
  "5.5: P1: Backspace at a quote that leads the first item, deleteContentBackward as beforeinput, no keydown",
  "5.5: P4: the code form, deleteContentBackward as beforeinput, no keydown",
  "5.8: Backspace at a quote's first line, deleteContentBackward as beforeinput, no keydown",
  "5.8: Backspace at a top-level first item's line, deleteContentBackward as beforeinput, no keydown",
  "5.8: a quote with a line break in its first line, Backspace, deleteContentBackward as beforeinput, no keydown",
  "5.8: the same, a quote with a paragraph, deleteContentBackward as beforeinput, no keydown",
  "D3: BQ el1 Backspace removes the line break only, deleteContentBackward as beforeinput, no keydown",
  "D3: BQB Backspace, deleteContentBackward as beforeinput, no keydown",
  "D3: D3 fourth case: RBQ Backspace, deleteContentBackward as beforeinput, no keydown",
  "D3: F11 line start after a break (D3), deleteContentBackward as beforeinput, no keydown",
  "D3: HB Delete, deleteContentForward as beforeinput, no keydown",
  "D3: QBQ Backspace, deleteContentBackward as beforeinput, no keydown",
  "D3: QBT Delete, deleteContentForward as beforeinput, no keydown",
  "D9: D9 in a lined quote, deleteContentForward as beforeinput, no keydown",
  "D9: D9: Backspace at a quote's start removes the rule before, deleteContentBackward after a keydown Unidentified 229",
  "D9: D9: Backspace at a quote's start removes the rule before, deleteContentBackward as beforeinput, no keydown",
  "D9: D9: Delete at a quote's end removes the rule after, deleteContentForward after a keydown Unidentified 229",
  "D9: D9: Delete at a quote's end removes the rule after, deleteContentForward as beforeinput, no keydown",
  "D9: D9: a code block, deleteContentBackward as beforeinput, no keydown",
  "D9: D9: a heading, deleteContentForward as beforeinput, no keydown",
  "D9: D9: the same from QR@1, deleteContentForward as beforeinput, no keydown",
  "D9: D9: the same from RQ@1, deleteContentBackward as beforeinput, no keydown",
  "F10: a caret in a word, Backspace, deleteContentBackward as beforeinput, no keydown",
  "F10: a paragraph's start after a root rule, Backspace, deleteContentBackward as beforeinput, no keydown",
  "FS3: FS3: a range Backspace, deleteContentBackward after a keydown Unidentified 229",
  "FS3: FS3: a range Backspace, deleteContentBackward as beforeinput, no keydown",
  "KS2: KS2: BRT Backspace, deleteContentBackward as beforeinput, no keydown",
  "KS3: KS3: TQR Nw@0 Backspace, deleteContentBackward as beforeinput, no keydown",
  "KS3: KS3: TR Nw@0 Backspace, deleteContentBackward as beforeinput, no keydown",
  "KS3: KS3: ol TR, deleteContentBackward as beforeinput, no keydown",
  "T45.7, the empty line's rule before the outdent: T45.7: Backspace in an empty line after a rule in a nested item removes the rule (d2), deleteContentBackward after a keydown Unidentified 229",
  "T45.7, the empty line's rule before the outdent: T45.7: Backspace in an empty line after a rule in a nested item removes the rule (d2), deleteContentBackward as beforeinput, no keydown",
  "T45.7, the empty line's rule before the outdent: T45.7: Backspace in an empty line after a rule in a nested item removes the rule (d7), deleteContentBackward as beforeinput, no keydown",
  "U8: Backspace, code start, rule before, nothing beyond, deleteContentBackward as beforeinput, no keydown",
  "U8: Backspace, code start, rule before, text beyond, deleteContentBackward as beforeinput, no keydown",
  "U8: Backspace, heading start, rule before, nothing beyond, deleteContentBackward as beforeinput, no keydown",
  "U8: Backspace, heading start, rule before, text beyond, deleteContentBackward as beforeinput, no keydown",
  "U8: Delete, code end, rule after, nothing beyond, deleteContentForward as beforeinput, no keydown",
  "U8: Delete, heading end, rule after, nothing beyond, deleteContentForward as beforeinput, no keydown",
  "map 1 group 9: map 1 group 9: an item holding only a rule, deleteContentBackward as beforeinput, no keydown",
  "the delete precedence (5.8): the empty line's rule runs before Lexical's join, deleteContentBackward after a keydown Unidentified 229",
  "the delete precedence (5.8): the empty line's rule runs before Lexical's join, deleteContentBackward as beforeinput, no keydown",
  "the delete precedence (5.8): the item-start join runs before Lexical's delete, deleteContentBackward as beforeinput, no keydown",
  "the delete precedence (5.8): the line break at a block's edge runs before Lexical's merge, deleteContentForward after a keydown Unidentified 229",
  "the delete precedence (5.8): the line break at a block's edge runs before Lexical's merge, deleteContentForward as beforeinput, no keydown",
  "the image removal: F11 image removal: a caret after an image, deleteContentBackward after a keydown Unidentified 229",
  "the image removal: F11 image removal: a caret after an image, deleteContentBackward as beforeinput, no keydown",
  "the image removal: F11: a caret before an image, deleteContentForward as beforeinput, no keydown",
  "the image removal: a caret directly after an image that ends a lined item: Backspace removes the image, deleteContentBackward as beforeinput, no keydown",
  "the image removal: an image node-selected at a lined item's end, Backspace: the image goes, deleteContentBackward after a keydown Unidentified 229",
  "the image removal: an image node-selected at a lined item's end, Backspace: the image goes, deleteContentBackward as beforeinput, no keydown",
  "the image removal: an image node-selected at a lined item's end, Delete: the image goes, Nw stays its own item, deleteContentForward as beforeinput, no keydown",
  "the join that carries an item's rest: F11 join that carries an item's rest, deleteContentBackward after a keydown Unidentified 229",
  "the join that carries an item's rest: F11 join that carries an item's rest, deleteContentBackward as beforeinput, no keydown",
]);

export const DELETE_CELLS: DeleteCell[] = [
  ...F10,
  ...OUTDENT,
  ...IMAGE,
  ...NOTHING_HELD,
  ...D9,
  ...U8_QUOTE,
  ...RESOLVED,
  ...EMPTY_LINE,
  ...REFUSED,
  ...SELECTED_RULE,
];
