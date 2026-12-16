// R2, Task 5: the cells of `rich-text-decorator-edge-carets.test.tsx`.
// Literals from Task 2's fixture at `<base>`
// (`rich-text-decorator-base-4.json`, R2's plans branch), from Task 5's own
// measurement at `<base>` where the fixture has none (the right-to-left
// route, the root blocks beside a rule), and from U1, U3 and U8 where they
// decide the write.

/** T12: a container, its stored value, and Backspace after a press on its rule. */
export type PressCell = {
  container: string;
  stored: string;
  write: string;
  caret: string;
  /** The caret after U3's three presses, where it is not `caret`. */
  caretAfterThreePresses?: string;
  typed: string;
};

export const PRESS_CELLS: PressCell[] = [
  {
    container: "beside code",
    stored: "<pre><code>C0w</code></pre><hr><pre><code>C2w</code></pre>",
    write: "<pre><code>C0w</code></pre><pre><code>C2w</code></pre>",
    caret: "text:C0w@3",
    typed: "<pre><code>C0wk</code></pre><pre><code>C2w</code></pre>",
  },
  {
    container: "beside headings",
    stored: "<h3>H0w</h3><hr><h3>H2w</h3>",
    write: "<h3>H0w</h3><h3>H2w</h3>",
    caret: "text:H0w@3",
    typed: "<h3>H0wk</h3><h3>H2w</h3>",
  },
  {
    container: "beside lists",
    stored: "<ul><li>Pw</li></ul><hr><ul><li>Nw</li></ul>",
    write: "<ul><li>Pw</li><li>Nw</li></ul>",
    caret: "text:Pw@2",
    typed: "<ul><li>Pwk</li><li>Nw</li></ul>",
  },
  {
    container: "lined QBR",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><br><hr></li><li>Nw</li></ul>",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><br /></li><li>Nw</li></ul>",
    caret: "element:listitem@2",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><br />k</li><li>Nw</li></ul>",
  },
  {
    container: "lined QR",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr></li><li>Nw</li></ul>",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:Q0w@3",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0wk</p></blockquote></li><li>Nw</li></ul>",
  },
  {
    container: "lined QTR",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote>T1w<hr></li><li>Nw</li></ul>",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote>T1w</li><li>Nw</li></ul>",
    caret: "text:T1w@3",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote>T1wk</li><li>Nw</li></ul>",
  },
  {
    container: "lined RQ",
    stored:
      "<ul><li>Pw</li><li><hr><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:Q1w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>kQ1w</p></blockquote></li><li>Nw</li></ul>",
  },
  {
    container: "lined RR",
    stored: "<ul><li>Pw</li><li><hr><hr></li><li>Nw</li></ul>",
    write: "<ul><li>Pw</li><li><hr /></li><li>Nw</li></ul>",
    caret: "element:listitem@0",
    typed: "<ul><li>Pw</li><li>k<hr /></li><li>Nw</li></ul>",
  },
  {
    container: "lined RT",
    stored: "<ul><li>Pw</li><li><hr>T1w</li><li>Nw</li></ul>",
    write: "<ul><li>Pw</li><li>T1w</li><li>Nw</li></ul>",
    // at `<base>` and here, with the press held as a person holds it: one
    // press leaves the page with no selection, so the page's selection
    // change after Backspace is read back into the text; after U3's three
    // presses the page's selection already stands at the item's start
    caret: "text:T1w@0",
    caretAfterThreePresses: "element:listitem@0",
    typed: "<ul><li>Pw</li><li>kT1w</li><li>Nw</li></ul>",
  },
  {
    container: "lined TR",
    stored: "<ul><li>Pw</li><li>T0w<hr></li><li>Nw</li></ul>",
    write: "<ul><li>Pw</li><li>T0w</li><li>Nw</li></ul>",
    caret: "text:T0w@3",
    typed: "<ul><li>Pw</li><li>T0wk</li><li>Nw</li></ul>",
  },
  {
    container: "lined TRT",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    write: "<ul><li>Pw</li><li>T0wT2w</li><li>Nw</li></ul>",
    caret: "text:T0wT2w@3",
    typed: "<ul><li>Pw</li><li>T0wkT2w</li><li>Nw</li></ul>",
  },
  {
    container: "lined quote",
    stored: "<blockquote>X0w<hr>X2w</blockquote>",
    write: "<blockquote>X0wX2w</blockquote>",
    caret: "text:X0wX2w@3",
    typed: "<blockquote>X0wkX2w</blockquote>",
  },
  {
    container: "nested item",
    stored: "<ul><li>Aw<ul><li>T0w<hr>T2w</li></ul></li></ul>",
    write: "<ul><li>Aw<ul><li>T0wT2w</li></ul></li></ul>",
    caret: "text:T0wT2w@3",
    typed: "<ul><li>Aw<ul><li>T0wkT2w</li></ul></li></ul>",
  },
  {
    container: "quote between paragraphs",
    stored: "<blockquote><p>Q0w</p><hr><p>Q2w</p></blockquote>",
    write: "<blockquote><p>Q0w</p><p>Q2w</p></blockquote>",
    caret: "text:Q0w@3",
    typed: "<blockquote><p>Q0wk</p><p>Q2w</p></blockquote>",
  },
  {
    container: "root",
    stored: "<p>T0w</p><hr><p>T2w</p>",
    write: "<p>T0w</p><p>T2w</p>",
    caret: "text:T0w@3",
    typed: "<p>T0wk</p><p>T2w</p>",
  },
  {
    container: "root, rule first",
    stored: "<hr><p>T1w</p>",
    write: "<p>T1w</p>",
    caret: "element:root@0",
    typed: "<p>k</p><p>T1w</p>",
  },
  {
    container: "root, rule last",
    stored: "<p>T0w</p><hr>",
    write: "<p>T0w</p>",
    caret: "text:T0w@3",
    typed: "<p>T0wk</p>",
  },
  {
    container: "root, two rules",
    stored: "<p>T0w</p><hr><hr><p>T3w</p>",
    write: "<p>T0w</p><hr /><p>T3w</p>",
    caret: "text:T0w@3",
    typed: "<p>T0wk</p><hr /><p>T3w</p>",
  },
];

export type EdgeCommand =
  | "letter"
  | "Enter"
  | "Backspace"
  | "Delete"
  | "Paragraph"
  | "Heading 2"
  | "Heading 3"
  | "Heading 4"
  | "Quote"
  | "Code"
  | "Bulleted list"
  | "Numbered list"
  | "Link"
  | "Divider"
  | "Image";

/**
 * A cell at an edge point: the write (null: none), the caret after when
 * the cell pins it, and what gives the literal: "moved caret" (`<base>`'s
 * result at the caret Task 5 moves the point to), "T2 at the moved caret"
 * (Task 6's Divider at that caret: the oracle's clause (2) under R2's
 * rules), "control" (`<base>`
 * already gives it at this route), "U1", "U8", or "no rule names it"
 * (`<base>`'s write kept; a control where `<base>`'s caret is kept too).
 */
export type EdgeCell = {
  command: EdgeCommand;
  write: string | null;
  caret?: string;
  by:
    | "moved caret"
    | "T2 at the moved caret"
    | "control"
    | "control, no rule names it"
    | "U1"
    | "U8"
    | "no rule names it";
  fixedPoint?: false;
};

export const QUOTE_ROUTE: EdgeCell[] = [
  {
    command: "letter",
    write: "<blockquote><p>Q0wk</p></blockquote><hr /><p>T2w</p>",
    caret: "text:Q0wk@4",
    by: "moved caret",
  },
  {
    command: "Enter",
    write: "<blockquote><p>Q0w</p><p></p></blockquote><hr /><p>T2w</p>",
    caret: "element:paragraph@0",
    by: "moved caret",
  },
  {
    command: "Backspace",
    write: "<blockquote><p>Q0</p></blockquote><hr /><p>T2w</p>",
    caret: "text:Q0@2",
    by: "moved caret",
  },
  {
    command: "Delete",
    write: "<blockquote><p>Q0w</p></blockquote><p>T2w</p>",
    caret: "text:Q0w@3",
    by: "U8",
  },
  {
    command: "Heading 2",
    write: "<blockquote><h2>Q0w</h2></blockquote><hr /><p>T2w</p>",
    caret: "text:Q0w@3",
    by: "moved caret",
  },
  {
    command: "Heading 3",
    write: "<blockquote><h3>Q0w</h3></blockquote><hr /><p>T2w</p>",
    caret: "text:Q0w@3",
    by: "moved caret",
  },
  {
    command: "Heading 4",
    write: "<blockquote><h4>Q0w</h4></blockquote><hr /><p>T2w</p>",
    caret: "text:Q0w@3",
    by: "moved caret",
  },
  { command: "Quote", write: null, caret: "text:Q0w@3", by: "moved caret" },
  {
    command: "Code",
    write:
      "<blockquote><pre><code>Q0w</code></pre></blockquote><hr /><p>T2w</p>",
    caret: "text:Q0w@3",
    by: "moved caret",
  },
  {
    command: "Bulleted list",
    write: "<ul><li>Q0w</li></ul><hr /><p>T2w</p>",
    caret: "text:Q0w@3",
    by: "moved caret",
  },
  {
    command: "Numbered list",
    write: "<ol><li>Q0w</li></ol><hr /><p>T2w</p>",
    caret: "text:Q0w@3",
    by: "moved caret",
  },
  {
    command: "Link",
    write: "<blockquote><p><a>Q0w</a></p></blockquote><hr /><p>T2w</p>",
    caret: "text:Q0w@3",
    by: "moved caret",
  },
  {
    command: "Divider",
    write: "<blockquote><p>Q0w</p></blockquote><hr /><hr /><p>T2w</p>",
    caret: "element:root@2",
    by: "T2 at the moved caret",
  },
  {
    command: "Image",
    write: "<blockquote><p>Q0w<img /></p></blockquote><hr /><p>T2w</p>",
    caret: "element:paragraph@2",
    by: "moved caret",
  },
];

export const LIST_ROUTE: EdgeCell[] = [
  {
    command: "letter",
    write: "<ul><li>Pwk</li></ul><hr /><p>T2w</p>",
    caret: "text:Pwk@3",
    by: "moved caret",
  },
  {
    command: "Enter",
    write: "<ul><li>Pw</li><li></li></ul><hr /><p>T2w</p>",
    caret: "element:listitem@0",
    by: "moved caret",
  },
  {
    command: "Backspace",
    write: "<ul><li>P</li></ul><hr /><p>T2w</p>",
    caret: "text:P@1",
    by: "moved caret",
  },
  { command: "Delete", write: null, caret: "text:T2w@3", by: "moved caret" },
  { command: "Paragraph", write: null, caret: "text:Pw@2", by: "moved caret" },
  {
    command: "Heading 2",
    write: "<h2>Pw</h2><hr /><p>T2w</p>",
    caret: "text:Pw@2",
    by: "moved caret",
  },
  {
    command: "Heading 3",
    write: "<h3>Pw</h3><hr /><p>T2w</p>",
    caret: "text:Pw@2",
    by: "moved caret",
  },
  {
    command: "Heading 4",
    write: "<h4>Pw</h4><hr /><p>T2w</p>",
    caret: "text:Pw@2",
    by: "moved caret",
  },
  {
    command: "Quote",
    write: "<blockquote>Pw</blockquote><hr /><p>T2w</p>",
    caret: "text:Pw@2",
    by: "moved caret",
  },
  {
    command: "Code",
    write: "<pre><code>Pw</code></pre><hr /><p>T2w</p>",
    caret: "text:Pw@2",
    by: "moved caret",
  },
  {
    command: "Bulleted list",
    write: "<p>Pw</p><hr /><p>T2w</p>",
    caret: "text:Pw@2",
    by: "moved caret",
  },
  {
    command: "Numbered list",
    write: "<ol><li>Pw</li></ol><hr /><p>T2w</p>",
    caret: "text:Pw@2",
    by: "moved caret",
  },
  {
    command: "Link",
    write: "<ul><li><a>Pw</a></li></ul><hr /><p>T2w</p>",
    caret: "text:Pw@2",
    by: "moved caret",
  },
  {
    command: "Divider",
    write: "<ul><li>Pw</li></ul><hr /><hr /><p>T2w</p>",
    caret: "element:root@2",
    by: "T2 at the moved caret",
  },
  {
    command: "Image",
    write: "<ul><li>Pw<img /></li></ul><hr /><p>T2w</p>",
    caret: "element:listitem@2",
    by: "moved caret",
  },
];

export const RTL_ROUTE: EdgeCell[] = [
  {
    command: "letter",
    write: "<h3>אבגk</h3><hr /><h3>T2w</h3>",
    caret: "text:אבגk@4",
    by: "moved caret",
  },
  {
    command: "Enter",
    write: "<h3>אבג</h3><p></p><hr /><h3>T2w</h3>",
    caret: "element:paragraph@0",
    by: "moved caret",
  },
  {
    command: "Backspace",
    write: "<h3>אב</h3><hr /><h3>T2w</h3>",
    caret: "text:אב@2",
    by: "moved caret",
  },
  {
    command: "Delete",
    write: "<h3>אבג</h3><h3>T2w</h3>",
    caret: "text:אבג@3",
    by: "moved caret",
  },
  {
    command: "Paragraph",
    write: "<p>אבג</p><hr /><h3>T2w</h3>",
    caret: "text:אבג@3",
    by: "moved caret",
  },
  {
    command: "Heading 2",
    write: "<h2>אבג</h2><hr /><h3>T2w</h3>",
    caret: "text:אבג@3",
    by: "moved caret",
  },
  { command: "Heading 3", write: null, caret: "text:אבג@3", by: "moved caret" },
  {
    command: "Heading 4",
    write: "<h4>אבג</h4><hr /><h3>T2w</h3>",
    caret: "text:אבג@3",
    by: "moved caret",
  },
  {
    command: "Quote",
    write: "<blockquote>אבג</blockquote><hr /><h3>T2w</h3>",
    caret: "text:אבג@3",
    by: "moved caret",
  },
  {
    command: "Code",
    write: "<pre><code>אבג</code></pre><hr /><h3>T2w</h3>",
    caret: "text:אבג@3",
    by: "moved caret",
  },
  {
    command: "Bulleted list",
    write: "<ul><li>אבג</li></ul><hr /><h3>T2w</h3>",
    caret: "text:אבג@3",
    by: "moved caret",
  },
  {
    command: "Numbered list",
    write: "<ol><li>אבג</li></ol><hr /><h3>T2w</h3>",
    caret: "text:אבג@3",
    by: "moved caret",
  },
  {
    command: "Link",
    write: "<h3><a>אבג</a></h3><hr /><h3>T2w</h3>",
    caret: "text:אבג@3",
    by: "moved caret",
  },
  {
    command: "Divider",
    write: "<h3>אבג</h3><hr /><hr /><h3>T2w</h3>",
    caret: "element:root@2",
    by: "T2 at the moved caret",
  },
  {
    command: "Image",
    write: "<h3>אבג<img /></h3><hr /><h3>T2w</h3>",
    caret: "element:heading@2",
    by: "moved caret",
  },
];

export const MIDDLE_RULE_ROUTE: EdgeCell[] = [
  {
    command: "letter",
    write: "<p>T0w</p><hr /><p>k</p><hr /><p>T4w</p>",
    caret: "text:k@1",
    by: "control",
  },
  {
    command: "Enter",
    write: "<p>T0w</p><hr /><p></p><hr /><p>T4w</p>",
    caret: "element:paragraph@0",
    by: "control, no rule names it",
  },
  {
    command: "Backspace",
    write: "<p>T0w</p><hr /><p>T4w</p>",
    caret: "text:T0w@3",
    by: "no rule names it",
  },
  {
    command: "Delete",
    write: "<p>T0w</p><hr /><p>T4w</p>",
    caret: "text:T4w@0",
    by: "no rule names it",
  },
  { command: "Paragraph", write: null, caret: "element:root@2", by: "control" },
  { command: "Heading 2", write: null, caret: "element:root@2", by: "control" },
  { command: "Heading 3", write: null, caret: "element:root@2", by: "control" },
  { command: "Heading 4", write: null, caret: "element:root@2", by: "control" },
  { command: "Quote", write: null, caret: "element:root@2", by: "control" },
  { command: "Code", write: null, caret: "element:root@2", by: "control" },
  {
    command: "Bulleted list",
    write: null,
    caret: "element:root@2",
    by: "control",
  },
  {
    command: "Numbered list",
    write: null,
    caret: "element:root@2",
    by: "control",
  },
  { command: "Link", write: null, caret: "element:root@2", by: "U1" },
  {
    command: "Divider",
    write: "<p>T0w</p><hr /><p></p><hr /><p></p><hr /><p>T4w</p>",
    by: "U1",
  },
  {
    command: "Image",
    write: "<p>T0w</p><hr /><p><img /></p><hr /><p>T4w</p>",
    caret: "element:paragraph@1",
    by: "control",
  },
];

export const ONLY_RULE_ROUTE: EdgeCell[] = [
  { command: "letter", write: "<p>k</p>", caret: "text:k@1", by: "control" },
  {
    command: "Backspace",
    write: null,
    caret: "element:root@0",
    by: "control",
    fixedPoint: false,
  },
  {
    command: "Delete",
    write: null,
    caret: "element:root@0",
    by: "control",
    fixedPoint: false,
  },
  {
    command: "Paragraph",
    write: null,
    caret: "element:root@0",
    by: "control",
    fixedPoint: false,
  },
  {
    command: "Heading 2",
    write: null,
    caret: "element:root@0",
    by: "control",
    fixedPoint: false,
  },
  {
    command: "Heading 3",
    write: null,
    caret: "element:root@0",
    by: "control",
    fixedPoint: false,
  },
  {
    command: "Heading 4",
    write: null,
    caret: "element:root@0",
    by: "control",
    fixedPoint: false,
  },
  {
    command: "Quote",
    write: null,
    caret: "element:root@0",
    by: "control",
    fixedPoint: false,
  },
  {
    command: "Code",
    write: null,
    caret: "element:root@0",
    by: "control",
    fixedPoint: false,
  },
  {
    command: "Bulleted list",
    write: null,
    caret: "element:root@0",
    by: "U1",
    fixedPoint: false,
  },
  {
    command: "Numbered list",
    write: null,
    caret: "element:root@0",
    by: "U1",
    fixedPoint: false,
  },
  {
    command: "Link",
    write: null,
    caret: "element:root@0",
    by: "control",
    fixedPoint: false,
  },
  {
    command: "Image",
    write: "<p><img /></p>",
    caret: "element:paragraph@1",
    by: "control",
  },
];

export const ENDS_WITH_RULE_ROUTE: EdgeCell[] = [
  {
    command: "letter",
    write: "<p>T0w</p><hr /><p>k</p>",
    caret: "text:k@1",
    by: "control",
  },
  {
    command: "Enter",
    write: "<p>T0w</p><hr /><p></p>",
    caret: "element:paragraph@0",
    by: "control, no rule names it",
  },
  {
    command: "Backspace",
    write: "<p>T0w</p>",
    caret: "element:root@1",
    by: "control",
  },
  {
    command: "Delete",
    write: "<p>T0w</p>",
    caret: "element:root@1",
    by: "control, no rule names it",
  },
  { command: "Paragraph", write: null, caret: "element:root@2", by: "control" },
  { command: "Heading 2", write: null, caret: "element:root@2", by: "control" },
  { command: "Heading 3", write: null, caret: "element:root@2", by: "control" },
  { command: "Heading 4", write: null, caret: "element:root@2", by: "control" },
  { command: "Quote", write: null, caret: "element:root@2", by: "control" },
  { command: "Code", write: null, caret: "element:root@2", by: "control" },
  {
    command: "Bulleted list",
    write: null,
    caret: "element:root@2",
    by: "control",
  },
  {
    command: "Numbered list",
    write: null,
    caret: "element:root@2",
    by: "control",
  },
  { command: "Link", write: null, caret: "element:root@2", by: "U1" },
  {
    command: "Divider",
    write: "<p>T0w</p><hr /><p></p><hr /><p></p>",
    by: "U1",
  },
  {
    command: "Image",
    write: "<p>T0w</p><hr /><p><img /></p>",
    caret: "element:paragraph@1",
    by: "control",
  },
];

export const ONLY_RULE_FOCUS_ROUTE: EdgeCell[] = [
  {
    command: "letter",
    write: "<hr /><p>k</p>",
    caret: "text:k@1",
    by: "control",
  },
  { command: "Paragraph", write: null, caret: "element:root@1", by: "control" },
  { command: "Heading 2", write: null, caret: "element:root@1", by: "control" },
  { command: "Heading 3", write: null, caret: "element:root@1", by: "control" },
  { command: "Heading 4", write: null, caret: "element:root@1", by: "control" },
  { command: "Quote", write: null, caret: "element:root@1", by: "control" },
  { command: "Code", write: null, caret: "element:root@1", by: "control" },
  {
    command: "Bulleted list",
    write: null,
    caret: "element:root@1",
    by: "control",
  },
  {
    command: "Numbered list",
    write: null,
    caret: "element:root@1",
    by: "control",
  },
  { command: "Link", write: null, caret: "element:root@1", by: "U1" },
  {
    command: "Image",
    write: "<hr /><p><img /></p>",
    caret: "element:paragraph@1",
    by: "control",
  },
];

/** U8: a root block's edge beside a root rule, Backspace or Delete. */
export type RootEdgeCell = {
  name: string;
  stored: string;
  word: string;
  offset: number;
  key: "Backspace" | "Delete";
  write: string | null;
  caret: string;
  by: "U8" | "control";
};

export const ROOT_EDGE_CELLS: RootEdgeCell[] = [
  {
    name: "code end, rule after, text beyond",
    stored: "<pre><code>C0w</code></pre><hr><p>T2w</p>",
    word: "C0w",
    offset: 3,
    key: "Delete",
    write: "<pre><code>C0w</code></pre><p>T2w</p>",
    caret: "text:C0w@3",
    by: "control",
  },
  {
    name: "code end, rule after, nothing beyond",
    stored: "<p>T0w</p><pre><code>C1w</code></pre><hr>",
    word: "C1w",
    offset: 3,
    key: "Delete",
    write: "<p>T0w</p><pre><code>C1w</code></pre>",
    caret: "text:C1w@3",
    by: "control",
  },
  {
    name: "code start, rule before, text beyond",
    stored: "<p>T0w</p><hr><pre><code>C2w</code></pre>",
    word: "C2w",
    offset: 0,
    key: "Backspace",
    write: "<p>T0w</p><pre><code>C2w</code></pre>",
    caret: "text:C2w@0",
    by: "control",
  },
  {
    name: "code start, rule before, nothing beyond",
    stored: "<hr><pre><code>C1w</code></pre><p>T2w</p>",
    word: "C1w",
    offset: 0,
    key: "Backspace",
    write: "<pre><code>C1w</code></pre><p>T2w</p>",
    caret: "text:C1w@0",
    by: "control",
  },
  {
    name: "quote end, rule after, text beyond",
    stored: "<blockquote><p>Q0w</p></blockquote><hr><p>T2w</p>",
    word: "Q0w",
    offset: 3,
    key: "Delete",
    write: "<blockquote><p>Q0w</p></blockquote><p>T2w</p>",
    caret: "text:Q0w@3",
    by: "U8",
  },
  {
    name: "quote end, rule after, nothing beyond",
    stored: "<p>T0w</p><blockquote><p>Q1w</p></blockquote><hr>",
    word: "Q1w",
    offset: 3,
    key: "Delete",
    write: "<p>T0w</p><blockquote><p>Q1w</p></blockquote>",
    caret: "text:Q1w@3",
    by: "U8",
  },
  {
    name: "quote start, rule before, text beyond",
    stored: "<p>T0w</p><hr><blockquote><p>Q2w</p></blockquote>",
    word: "Q2w",
    offset: 0,
    key: "Backspace",
    write: "<p>T0w</p><blockquote><p>Q2w</p></blockquote>",
    caret: "text:Q2w@0",
    by: "U8",
  },
  {
    name: "quote start, rule before, nothing beyond",
    stored: "<hr><blockquote><p>Q1w</p></blockquote><p>T2w</p>",
    word: "Q1w",
    offset: 0,
    key: "Backspace",
    write: "<blockquote><p>Q1w</p></blockquote><p>T2w</p>",
    caret: "text:Q1w@0",
    by: "U8",
  },
  {
    name: "heading end, rule after, text beyond",
    stored: "<h2>H0w</h2><hr><p>T2w</p>",
    word: "H0w",
    offset: 3,
    key: "Delete",
    write: "<h2>H0w</h2><p>T2w</p>",
    caret: "text:H0w@3",
    by: "control",
  },
  {
    name: "heading end, rule after, nothing beyond",
    stored: "<p>T0w</p><h2>H1w</h2><hr>",
    word: "H1w",
    offset: 3,
    key: "Delete",
    write: "<p>T0w</p><h2>H1w</h2>",
    caret: "text:H1w@3",
    by: "control",
  },
  {
    name: "heading start, rule before, text beyond",
    stored: "<p>T0w</p><hr><h2>H2w</h2>",
    word: "H2w",
    offset: 0,
    key: "Backspace",
    write: "<p>T0w</p><h2>H2w</h2>",
    caret: "text:H2w@0",
    by: "control",
  },
  {
    name: "heading start, rule before, nothing beyond",
    stored: "<hr><h2>H1w</h2><p>T2w</p>",
    word: "H1w",
    offset: 0,
    key: "Backspace",
    write: "<h2>H1w</h2><p>T2w</p>",
    caret: "text:H1w@0",
    by: "control",
  },
  {
    name: "quote of two end, rule after",
    stored: "<blockquote><p>Q0a</p><p>Q0b</p></blockquote><hr><p>T2w</p>",
    word: "Q0b",
    offset: 3,
    key: "Delete",
    write: "<blockquote><p>Q0a</p><p>Q0b</p></blockquote><p>T2w</p>",
    caret: "text:Q0b@3",
    by: "U8",
  },
  {
    name: "quote of two start, rule before",
    stored: "<p>T0w</p><hr><blockquote><p>Q2a</p><p>Q2b</p></blockquote>",
    word: "Q2a",
    offset: 0,
    key: "Backspace",
    write: "<p>T0w</p><blockquote><p>Q2a</p><p>Q2b</p></blockquote>",
    caret: "text:Q2a@0",
    by: "U8",
  },
];
