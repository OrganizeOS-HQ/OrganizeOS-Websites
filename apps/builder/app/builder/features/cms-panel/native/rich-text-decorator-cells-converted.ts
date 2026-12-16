// R2, Task 7: the cells of `rich-text-decorator-converted.test.tsx`, from
// Task 2 Step 6 (`rich-text-decorator-base-6.json` on R2's plans branch) and,
// for HB el1, CB el1, HT@1 and CT@1, from Task 7's own measurement at
// `<base>` with the same measuring file. `by` names what decides the cell:
// "control" where `<base>` gives it, else the requirement.

export type ConvertedCell = {
  /** The point's name: an element point of the grids, or a row's name. */
  point: string;
  stored: string;
  /** How the caret is placed (`PLACES` in the test file). */
  place: string;
  command: ConvertedCommand;
  write: string | null;
  caret: string;
  typed: string;
  by: "control" | "T9" | "T9 at the moved caret" | "T11";
};

export type ConvertedCommand =
  | "Paragraph"
  | "Heading 2"
  | "Quote"
  | "Code"
  | "list off"
  | "Link"
  | "Image"
  | "Divider";

/** T9: Block type and list off at an element caret. */
export const T9_CELLS: ConvertedCell[] = [
  {
    point: "AQ el1",
    stored:
      '<ul><li>Pw</li><li><a href="https://example.org/a">Aw</a><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>',
    place: "AQ el1",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><pre><code>Aw</code></pre><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:Aw@2",
    typed:
      "<ul><li>Pw</li><li><pre><code>Awk</code></pre><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "AQ el1",
    stored:
      '<ul><li>Pw</li><li><a href="https://example.org/a">Aw</a><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>',
    place: "AQ el1",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><h2><a>Aw</a></h2><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:Aw@2",
    typed:
      "<ul><li>Pw</li><li><h2><a>Aw</a>k</h2><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "AQ el1",
    stored:
      '<ul><li>Pw</li><li><a href="https://example.org/a">Aw</a><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>',
    place: "AQ el1",
    command: "Paragraph",
    write: null,
    caret: "text:Aw@2",
    typed:
      "<ul><li>Pw</li><li><a>Aw</a>k<blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "AQ el1",
    stored:
      '<ul><li>Pw</li><li><a href="https://example.org/a">Aw</a><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>',
    place: "AQ el1",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><blockquote><a>Aw</a></blockquote><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:Aw@2",
    typed:
      "<ul><li>Pw</li><li><blockquote><a>Aw</a>k</blockquote><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "AQ el1",
    stored:
      '<ul><li>Pw</li><li><a href="https://example.org/a">Aw</a><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>',
    place: "AQ el1",
    command: "list off",
    write:
      "<p>Pw</p><p><a>Aw</a></p><blockquote><p>Q1w</p></blockquote><p>Nw</p>",
    caret: "text:Aw@2",
    typed:
      "<p>Pw</p><p><a>Aw</a>k</p><blockquote><p>Q1w</p></blockquote><p>Nw</p>",
    by: "control",
  },
  {
    point: "BQ el1",
    stored:
      "<ul><li>Pw</li><li><br><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "BQ el1",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><pre><code>\n</code></pre><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:code@1",
    typed:
      "<ul><li>Pw</li><li><pre><code>\nk</code></pre><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "BQ el1",
    stored:
      "<ul><li>Pw</li><li><br><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "BQ el1",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><h2><br /></h2><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:heading@1",
    typed:
      "<ul><li>Pw</li><li><h2><br />k</h2><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "BQ el1",
    stored:
      "<ul><li>Pw</li><li><br><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "BQ el1",
    command: "Paragraph",
    write: null,
    caret: "element:listitem@1",
    typed:
      "<ul><li>Pw</li><li><br />k<blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "BQ el1",
    stored:
      "<ul><li>Pw</li><li><br><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "BQ el1",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><blockquote><br /></blockquote><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:quote@1",
    typed:
      "<ul><li>Pw</li><li><blockquote><br />k</blockquote><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "BQ el1",
    stored:
      "<ul><li>Pw</li><li><br><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "BQ el1",
    command: "list off",
    write: "<p>Pw</p><p><br /></p><blockquote><p>Q1w</p></blockquote><p>Nw</p>",
    caret: "element:paragraph@1",
    typed:
      "<p>Pw</p><p><br />k</p><blockquote><p>Q1w</p></blockquote><p>Nw</p>",
    by: "control",
  },
  {
    point: "CB el1",
    stored:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre><br></li><li>Nw</li></ul>",
    place: "CB el1",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre><pre><code>\n</code></pre></li><li>Nw</li></ul>",
    caret: "element:code@0",
    typed:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre><pre><code>k\n</code></pre></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "CB el1",
    stored:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre><br></li><li>Nw</li></ul>",
    place: "CB el1",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre><h2><br /></h2></li><li>Nw</li></ul>",
    caret: "element:heading@0",
    typed:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre><h2>k<br /></h2></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "CB el1",
    stored:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre><br></li><li>Nw</li></ul>",
    place: "CB el1",
    command: "Paragraph",
    write: null,
    caret: "element:listitem@1",
    typed:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre>k<br /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "CB el1",
    stored:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre><br></li><li>Nw</li></ul>",
    place: "CB el1",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre><blockquote><br /></blockquote></li><li>Nw</li></ul>",
    caret: "element:quote@0",
    typed:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre><blockquote>k<br /></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "CB el1",
    stored:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre><br></li><li>Nw</li></ul>",
    place: "CB el1",
    command: "list off",
    write: "<p>Pw</p><pre><code>C0w</code></pre><p><br /></p><p>Nw</p>",
    caret: "element:paragraph@0",
    typed: "<p>Pw</p><pre><code>C0w</code></pre><p>k<br /></p><p>Nw</p>",
    by: "T9",
  },
  {
    point: "CT@1",
    stored:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre>T1w</li><li>Nw</li></ul>",
    place: "CT@1",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre><pre><code>T1w</code></pre></li><li>Nw</li></ul>",
    caret: "text:T1w@0",
    typed:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre><pre><code>kT1w</code></pre></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "CT@1",
    stored:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre>T1w</li><li>Nw</li></ul>",
    place: "CT@1",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre><h2>T1w</h2></li><li>Nw</li></ul>",
    caret: "text:T1w@0",
    typed:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre><h2>kT1w</h2></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "CT@1",
    stored:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre>T1w</li><li>Nw</li></ul>",
    place: "CT@1",
    command: "Paragraph",
    write: null,
    caret: "text:T1w@0",
    typed:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre>kT1w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "CT@1",
    stored:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre>T1w</li><li>Nw</li></ul>",
    place: "CT@1",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre><blockquote>T1w</blockquote></li><li>Nw</li></ul>",
    caret: "text:T1w@0",
    typed:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre><blockquote>kT1w</blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "CT@1",
    stored:
      "<ul><li>Pw</li><li><pre><code>C0w</code></pre>T1w</li><li>Nw</li></ul>",
    place: "CT@1",
    command: "list off",
    write: "<p>Pw</p><pre><code>C0w</code></pre><p>T1w</p><p>Nw</p>",
    caret: "text:T1w@0",
    typed: "<p>Pw</p><pre><code>C0w</code></pre><p>kT1w</p><p>Nw</p>",
    by: "control",
  },
  {
    point: "HB el1",
    stored: "<ul><li>Pw</li><li><h3>H0w</h3><br></li><li>Nw</li></ul>",
    place: "HB el1",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><h3>H0w</h3><pre><code>\n</code></pre></li><li>Nw</li></ul>",
    caret: "element:code@0",
    typed:
      "<ul><li>Pw</li><li><h3>H0w</h3><pre><code>k\n</code></pre></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "HB el1",
    stored: "<ul><li>Pw</li><li><h3>H0w</h3><br></li><li>Nw</li></ul>",
    place: "HB el1",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><h3>H0w</h3><h2><br /></h2></li><li>Nw</li></ul>",
    caret: "element:heading@0",
    typed:
      "<ul><li>Pw</li><li><h3>H0w</h3><h2>k<br /></h2></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "HB el1",
    stored: "<ul><li>Pw</li><li><h3>H0w</h3><br></li><li>Nw</li></ul>",
    place: "HB el1",
    command: "Paragraph",
    write: null,
    caret: "element:listitem@1",
    typed: "<ul><li>Pw</li><li><h3>H0w</h3>k<br /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "HB el1",
    stored: "<ul><li>Pw</li><li><h3>H0w</h3><br></li><li>Nw</li></ul>",
    place: "HB el1",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><h3>H0w</h3><blockquote><br /></blockquote></li><li>Nw</li></ul>",
    caret: "element:quote@0",
    typed:
      "<ul><li>Pw</li><li><h3>H0w</h3><blockquote>k<br /></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "HB el1",
    stored: "<ul><li>Pw</li><li><h3>H0w</h3><br></li><li>Nw</li></ul>",
    place: "HB el1",
    command: "list off",
    write: "<p>Pw</p><h3>H0w</h3><p><br /></p><p>Nw</p>",
    caret: "element:paragraph@0",
    typed: "<p>Pw</p><h3>H0w</h3><p>k<br /></p><p>Nw</p>",
    by: "T9",
  },
  {
    point: "HT@1",
    stored: "<ul><li>Pw</li><li><h3>H0w</h3>T1w</li><li>Nw</li></ul>",
    place: "HT@1",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><h3>H0w</h3><pre><code>T1w</code></pre></li><li>Nw</li></ul>",
    caret: "text:T1w@0",
    typed:
      "<ul><li>Pw</li><li><h3>H0w</h3><pre><code>kT1w</code></pre></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "HT@1",
    stored: "<ul><li>Pw</li><li><h3>H0w</h3>T1w</li><li>Nw</li></ul>",
    place: "HT@1",
    command: "Heading 2",
    write: "<ul><li>Pw</li><li><h3>H0w</h3><h2>T1w</h2></li><li>Nw</li></ul>",
    caret: "text:T1w@0",
    typed: "<ul><li>Pw</li><li><h3>H0w</h3><h2>kT1w</h2></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "HT@1",
    stored: "<ul><li>Pw</li><li><h3>H0w</h3>T1w</li><li>Nw</li></ul>",
    place: "HT@1",
    command: "Paragraph",
    write: null,
    caret: "text:T1w@0",
    typed: "<ul><li>Pw</li><li><h3>H0w</h3>kT1w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "HT@1",
    stored: "<ul><li>Pw</li><li><h3>H0w</h3>T1w</li><li>Nw</li></ul>",
    place: "HT@1",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><h3>H0w</h3><blockquote>T1w</blockquote></li><li>Nw</li></ul>",
    caret: "text:T1w@0",
    typed:
      "<ul><li>Pw</li><li><h3>H0w</h3><blockquote>kT1w</blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "HT@1",
    stored: "<ul><li>Pw</li><li><h3>H0w</h3>T1w</li><li>Nw</li></ul>",
    place: "HT@1",
    command: "list off",
    write: "<p>Pw</p><h3>H0w</h3><p>T1w</p><p>Nw</p>",
    caret: "text:T1w@0",
    typed: "<p>Pw</p><h3>H0w</h3><p>kT1w</p><p>Nw</p>",
    by: "control",
  },
  {
    point: "QA el1",
    stored:
      '<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><a href="https://example.org/a">Lw</a></li><li>Nw</li></ul>',
    place: "QA el1",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><pre><code>Lw</code></pre></li><li>Nw</li></ul>",
    caret: "text:Lw@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><pre><code>kLw</code></pre></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QA el1",
    stored:
      '<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><a href="https://example.org/a">Lw</a></li><li>Nw</li></ul>',
    place: "QA el1",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><h2><a>Lw</a></h2></li><li>Nw</li></ul>",
    caret: "text:Lw@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><h2>k<a>Lw</a></h2></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QA el1",
    stored:
      '<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><a href="https://example.org/a">Lw</a></li><li>Nw</li></ul>',
    place: "QA el1",
    command: "Paragraph",
    write: null,
    caret: "text:Lw@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote>k<a>Lw</a></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QA el1",
    stored:
      '<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><a href="https://example.org/a">Lw</a></li><li>Nw</li></ul>',
    place: "QA el1",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><blockquote><a>Lw</a></blockquote></li><li>Nw</li></ul>",
    caret: "text:Lw@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><blockquote>k<a>Lw</a></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QA el1",
    stored:
      '<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><a href="https://example.org/a">Lw</a></li><li>Nw</li></ul>',
    place: "QA el1",
    command: "list off",
    write:
      "<p>Pw</p><blockquote><p>Q0w</p></blockquote><p><a>Lw</a></p><p>Nw</p>",
    caret: "text:Lw@0",
    typed:
      "<p>Pw</p><blockquote><p>Q0w</p></blockquote><p>k<a>Lw</a></p><p>Nw</p>",
    by: "control",
  },
  {
    point: "QB el1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><br></li><li>Nw</li></ul>",
    place: "QB el1",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><pre><code>\n</code></pre></li><li>Nw</li></ul>",
    caret: "element:code@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><pre><code>k\n</code></pre></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QB el1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><br></li><li>Nw</li></ul>",
    place: "QB el1",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><h2><br /></h2></li><li>Nw</li></ul>",
    caret: "element:heading@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><h2>k<br /></h2></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QB el1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><br></li><li>Nw</li></ul>",
    place: "QB el1",
    command: "Paragraph",
    write: null,
    caret: "element:listitem@1",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote>k<br /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QB el1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><br></li><li>Nw</li></ul>",
    place: "QB el1",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><blockquote><br /></blockquote></li><li>Nw</li></ul>",
    caret: "element:quote@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><blockquote>k<br /></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QB el1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><br></li><li>Nw</li></ul>",
    place: "QB el1",
    command: "list off",
    write: "<p>Pw</p><blockquote><p>Q0w</p></blockquote><p><br /></p><p>Nw</p>",
    caret: "element:paragraph@0",
    typed:
      "<p>Pw</p><blockquote><p>Q0w</p></blockquote><p>k<br /></p><p>Nw</p>",
    by: "T9",
  },
  {
    point: "QR@0",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr></li><li>Nw</li></ul>",
    place: "QR@0",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><blockquote><pre><code>Q0w</code></pre></blockquote><hr /></li><li>Nw</li></ul>",
    caret: "text:Q0w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><pre><code>kQ0w</code></pre></blockquote><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QR@0",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr></li><li>Nw</li></ul>",
    place: "QR@0",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><blockquote><h2>Q0w</h2></blockquote><hr /></li><li>Nw</li></ul>",
    caret: "text:Q0w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><h2>kQ0w</h2></blockquote><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QR@0",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr></li><li>Nw</li></ul>",
    place: "QR@0",
    command: "Paragraph",
    write: null,
    caret: "text:Q0w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>kQ0w</p></blockquote><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QR@0",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr></li><li>Nw</li></ul>",
    place: "QR@0",
    command: "Quote",
    write: null,
    caret: "text:Q0w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>kQ0w</p></blockquote><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QR@0",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr></li><li>Nw</li></ul>",
    place: "QR@0",
    command: "list off",
    write: "<p>Pw</p><blockquote><p>Q0w</p></blockquote><hr /><p>Nw</p>",
    caret: "text:Q0w@0",
    typed: "<p>Pw</p><blockquote><p>kQ0w</p></blockquote><hr /><p>Nw</p>",
    by: "control",
  },
  {
    point: "QR@1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr></li><li>Nw</li></ul>",
    place: "QR@1",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><blockquote><pre><code>Q0w</code></pre></blockquote><hr /></li><li>Nw</li></ul>",
    caret: "text:Q0w@3",
    typed:
      "<ul><li>Pw</li><li><blockquote><pre><code>Q0wk</code></pre></blockquote><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QR@1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr></li><li>Nw</li></ul>",
    place: "QR@1",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><blockquote><h2>Q0w</h2></blockquote><hr /></li><li>Nw</li></ul>",
    caret: "text:Q0w@3",
    typed:
      "<ul><li>Pw</li><li><blockquote><h2>Q0wk</h2></blockquote><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QR@1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr></li><li>Nw</li></ul>",
    place: "QR@1",
    command: "Paragraph",
    write: null,
    caret: "text:Q0w@3",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0wk</p></blockquote><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QR@1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr></li><li>Nw</li></ul>",
    place: "QR@1",
    command: "Quote",
    write: null,
    caret: "text:Q0w@3",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0wk</p></blockquote><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QR@1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr></li><li>Nw</li></ul>",
    place: "QR@1",
    command: "list off",
    write: "<p>Pw</p><blockquote><p>Q0w</p></blockquote><hr /><p>Nw</p>",
    caret: "text:Q0w@3",
    typed: "<p>Pw</p><blockquote><p>Q0wk</p></blockquote><hr /><p>Nw</p>",
    by: "control",
  },
  {
    point: "QR@2",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr></li><li>Nw</li></ul>",
    place: "QR@2",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr /><pre><code></code></pre></li><li>Nw</li></ul>",
    caret: "element:code@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr /><pre><code>k</code></pre></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QR@2",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr></li><li>Nw</li></ul>",
    place: "QR@2",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr /><h2></h2></li><li>Nw</li></ul>",
    caret: "element:heading@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr /><h2>k</h2></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QR@2",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr></li><li>Nw</li></ul>",
    place: "QR@2",
    command: "Paragraph",
    write: null,
    caret: "element:listitem@2",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr />k</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QR@2",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr></li><li>Nw</li></ul>",
    place: "QR@2",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr /><blockquote></blockquote></li><li>Nw</li></ul>",
    caret: "element:quote@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr /><blockquote>k</blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QRQ@0",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    place: "QRQ@0",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><blockquote><pre><code>Q0w</code></pre></blockquote><hr /><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:Q0w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><pre><code>kQ0w</code></pre></blockquote><hr /><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QRQ@0",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    place: "QRQ@0",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><blockquote><h2>Q0w</h2></blockquote><hr /><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:Q0w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><h2>kQ0w</h2></blockquote><hr /><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QRQ@0",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    place: "QRQ@0",
    command: "Paragraph",
    write: null,
    caret: "text:Q0w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>kQ0w</p></blockquote><hr /><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QRQ@0",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    place: "QRQ@0",
    command: "Quote",
    write: null,
    caret: "text:Q0w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>kQ0w</p></blockquote><hr /><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QRQ@0",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    place: "QRQ@0",
    command: "list off",
    write:
      "<p>Pw</p><blockquote><p>Q0w</p></blockquote><hr /><blockquote><p>Q2w</p></blockquote><p>Nw</p>",
    caret: "text:Q0w@0",
    typed:
      "<p>Pw</p><blockquote><p>kQ0w</p></blockquote><hr /><blockquote><p>Q2w</p></blockquote><p>Nw</p>",
    by: "control",
  },
  {
    point: "QRQ@1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    place: "QRQ@1",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><blockquote><pre><code>Q0w</code></pre></blockquote><hr /><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:Q0w@3",
    typed:
      "<ul><li>Pw</li><li><blockquote><pre><code>Q0wk</code></pre></blockquote><hr /><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QRQ@1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    place: "QRQ@1",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><blockquote><h2>Q0w</h2></blockquote><hr /><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:Q0w@3",
    typed:
      "<ul><li>Pw</li><li><blockquote><h2>Q0wk</h2></blockquote><hr /><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QRQ@1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    place: "QRQ@1",
    command: "Paragraph",
    write: null,
    caret: "text:Q0w@3",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0wk</p></blockquote><hr /><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QRQ@1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    place: "QRQ@1",
    command: "Quote",
    write: null,
    caret: "text:Q0w@3",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0wk</p></blockquote><hr /><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QRQ@1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    place: "QRQ@1",
    command: "list off",
    write:
      "<p>Pw</p><blockquote><p>Q0w</p></blockquote><hr /><blockquote><p>Q2w</p></blockquote><p>Nw</p>",
    caret: "text:Q0w@3",
    typed:
      "<p>Pw</p><blockquote><p>Q0wk</p></blockquote><hr /><blockquote><p>Q2w</p></blockquote><p>Nw</p>",
    by: "control",
  },
  {
    point: "QRQ@2",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    place: "QRQ@2",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr /><blockquote><pre><code>Q2w</code></pre></blockquote></li><li>Nw</li></ul>",
    caret: "text:Q2w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr /><blockquote><pre><code>kQ2w</code></pre></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QRQ@2",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    place: "QRQ@2",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr /><blockquote><h2>Q2w</h2></blockquote></li><li>Nw</li></ul>",
    caret: "text:Q2w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr /><blockquote><h2>kQ2w</h2></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QRQ@2",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    place: "QRQ@2",
    command: "Paragraph",
    write: null,
    caret: "text:Q2w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr /><blockquote><p>kQ2w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QRQ@2",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    place: "QRQ@2",
    command: "Quote",
    write: null,
    caret: "text:Q2w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr /><blockquote><p>kQ2w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QRQ@2",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    place: "QRQ@2",
    command: "list off",
    write:
      "<p>Pw</p><blockquote><p>Q0w</p></blockquote><hr /><blockquote><p>Q2w</p></blockquote><p>Nw</p>",
    caret: "text:Q2w@0",
    typed:
      "<p>Pw</p><blockquote><p>Q0w</p></blockquote><hr /><blockquote><p>kQ2w</p></blockquote><p>Nw</p>",
    by: "control",
  },
  {
    point: "QRQ@3",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    place: "QRQ@3",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr /><blockquote><pre><code>Q2w</code></pre></blockquote></li><li>Nw</li></ul>",
    caret: "text:Q2w@3",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr /><blockquote><pre><code>Q2wk</code></pre></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QRQ@3",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    place: "QRQ@3",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr /><blockquote><h2>Q2w</h2></blockquote></li><li>Nw</li></ul>",
    caret: "text:Q2w@3",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr /><blockquote><h2>Q2wk</h2></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QRQ@3",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    place: "QRQ@3",
    command: "Paragraph",
    write: null,
    caret: "text:Q2w@3",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr /><blockquote><p>Q2wk</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QRQ@3",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    place: "QRQ@3",
    command: "Quote",
    write: null,
    caret: "text:Q2w@3",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr /><blockquote><p>Q2wk</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QRQ@3",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote></li><li>Nw</li></ul>",
    place: "QRQ@3",
    command: "list off",
    write:
      "<p>Pw</p><blockquote><p>Q0w</p></blockquote><hr /><blockquote><p>Q2w</p></blockquote><p>Nw</p>",
    caret: "text:Q2w@3",
    typed:
      "<p>Pw</p><blockquote><p>Q0w</p></blockquote><hr /><blockquote><p>Q2wk</p></blockquote><p>Nw</p>",
    by: "control",
  },
  {
    point: "QT@1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote>T1w</li><li>Nw</li></ul>",
    place: "QT@1",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><pre><code>T1w</code></pre></li><li>Nw</li></ul>",
    caret: "text:T1w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><pre><code>kT1w</code></pre></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QT@1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote>T1w</li><li>Nw</li></ul>",
    place: "QT@1",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><h2>T1w</h2></li><li>Nw</li></ul>",
    caret: "text:T1w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><h2>kT1w</h2></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QT@1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote>T1w</li><li>Nw</li></ul>",
    place: "QT@1",
    command: "Paragraph",
    write: null,
    caret: "text:T1w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote>kT1w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QT@1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote>T1w</li><li>Nw</li></ul>",
    place: "QT@1",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><blockquote>T1w</blockquote></li><li>Nw</li></ul>",
    caret: "text:T1w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><blockquote>kT1w</blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "QT@1",
    stored:
      "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote>T1w</li><li>Nw</li></ul>",
    place: "QT@1",
    command: "list off",
    write: "<p>Pw</p><blockquote><p>Q0w</p></blockquote><p>T1w</p><p>Nw</p>",
    caret: "text:T1w@0",
    typed: "<p>Pw</p><blockquote><p>Q0w</p></blockquote><p>kT1w</p><p>Nw</p>",
    by: "control",
  },
  {
    point: "RQ@0",
    stored:
      "<ul><li>Pw</li><li><hr><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "RQ@0",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><pre><code></code></pre><hr /><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:code@0",
    typed:
      "<ul><li>Pw</li><li><pre><code>k</code></pre><hr /><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RQ@0",
    stored:
      "<ul><li>Pw</li><li><hr><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "RQ@0",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><h2></h2><hr /><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:heading@0",
    typed:
      "<ul><li>Pw</li><li><h2>k</h2><hr /><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RQ@0",
    stored:
      "<ul><li>Pw</li><li><hr><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "RQ@0",
    command: "Paragraph",
    write: null,
    caret: "element:listitem@0",
    typed:
      "<ul><li>Pw</li><li>k<hr /><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RQ@0",
    stored:
      "<ul><li>Pw</li><li><hr><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "RQ@0",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><blockquote></blockquote><hr /><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "element:quote@0",
    typed:
      "<ul><li>Pw</li><li><blockquote>k</blockquote><hr /><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RQ@1",
    stored:
      "<ul><li>Pw</li><li><hr><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "RQ@1",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><hr /><blockquote><pre><code>Q1w</code></pre></blockquote></li><li>Nw</li></ul>",
    caret: "text:Q1w@0",
    typed:
      "<ul><li>Pw</li><li><hr /><blockquote><pre><code>kQ1w</code></pre></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RQ@1",
    stored:
      "<ul><li>Pw</li><li><hr><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "RQ@1",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><hr /><blockquote><h2>Q1w</h2></blockquote></li><li>Nw</li></ul>",
    caret: "text:Q1w@0",
    typed:
      "<ul><li>Pw</li><li><hr /><blockquote><h2>kQ1w</h2></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RQ@1",
    stored:
      "<ul><li>Pw</li><li><hr><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "RQ@1",
    command: "Paragraph",
    write: null,
    caret: "text:Q1w@0",
    typed:
      "<ul><li>Pw</li><li><hr /><blockquote><p>kQ1w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RQ@1",
    stored:
      "<ul><li>Pw</li><li><hr><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "RQ@1",
    command: "Quote",
    write: null,
    caret: "text:Q1w@0",
    typed:
      "<ul><li>Pw</li><li><hr /><blockquote><p>kQ1w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RQ@1",
    stored:
      "<ul><li>Pw</li><li><hr><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "RQ@1",
    command: "list off",
    write: "<p>Pw</p><hr /><blockquote><p>Q1w</p></blockquote><p>Nw</p>",
    caret: "text:Q1w@0",
    typed: "<p>Pw</p><hr /><blockquote><p>kQ1w</p></blockquote><p>Nw</p>",
    by: "control",
  },
  {
    point: "RQ@2",
    stored:
      "<ul><li>Pw</li><li><hr><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "RQ@2",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><hr /><blockquote><pre><code>Q1w</code></pre></blockquote></li><li>Nw</li></ul>",
    caret: "text:Q1w@3",
    typed:
      "<ul><li>Pw</li><li><hr /><blockquote><pre><code>Q1wk</code></pre></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RQ@2",
    stored:
      "<ul><li>Pw</li><li><hr><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "RQ@2",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><hr /><blockquote><h2>Q1w</h2></blockquote></li><li>Nw</li></ul>",
    caret: "text:Q1w@3",
    typed:
      "<ul><li>Pw</li><li><hr /><blockquote><h2>Q1wk</h2></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RQ@2",
    stored:
      "<ul><li>Pw</li><li><hr><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "RQ@2",
    command: "Paragraph",
    write: null,
    caret: "text:Q1w@3",
    typed:
      "<ul><li>Pw</li><li><hr /><blockquote><p>Q1wk</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RQ@2",
    stored:
      "<ul><li>Pw</li><li><hr><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "RQ@2",
    command: "Quote",
    write: null,
    caret: "text:Q1w@3",
    typed:
      "<ul><li>Pw</li><li><hr /><blockquote><p>Q1wk</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RQ@2",
    stored:
      "<ul><li>Pw</li><li><hr><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "RQ@2",
    command: "list off",
    write: "<p>Pw</p><hr /><blockquote><p>Q1w</p></blockquote><p>Nw</p>",
    caret: "text:Q1w@3",
    typed: "<p>Pw</p><hr /><blockquote><p>Q1wk</p></blockquote><p>Nw</p>",
    by: "control",
  },
  {
    point: "RR@0",
    stored: "<ul><li>Pw</li><li><hr><hr></li><li>Nw</li></ul>",
    place: "RR@0",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><pre><code></code></pre><hr /><hr /></li><li>Nw</li></ul>",
    caret: "element:code@0",
    typed:
      "<ul><li>Pw</li><li><pre><code>k</code></pre><hr /><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RR@0",
    stored: "<ul><li>Pw</li><li><hr><hr></li><li>Nw</li></ul>",
    place: "RR@0",
    command: "Heading 2",
    write: "<ul><li>Pw</li><li><h2></h2><hr /><hr /></li><li>Nw</li></ul>",
    caret: "element:heading@0",
    typed: "<ul><li>Pw</li><li><h2>k</h2><hr /><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RR@0",
    stored: "<ul><li>Pw</li><li><hr><hr></li><li>Nw</li></ul>",
    place: "RR@0",
    command: "Paragraph",
    write: null,
    caret: "element:listitem@0",
    typed: "<ul><li>Pw</li><li>k<hr /><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RR@0",
    stored: "<ul><li>Pw</li><li><hr><hr></li><li>Nw</li></ul>",
    place: "RR@0",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><blockquote></blockquote><hr /><hr /></li><li>Nw</li></ul>",
    caret: "element:quote@0",
    typed:
      "<ul><li>Pw</li><li><blockquote>k</blockquote><hr /><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RR@1",
    stored: "<ul><li>Pw</li><li><hr><hr></li><li>Nw</li></ul>",
    place: "RR@1",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><hr /><pre><code></code></pre><hr /></li><li>Nw</li></ul>",
    caret: "element:code@0",
    typed:
      "<ul><li>Pw</li><li><hr /><pre><code>k</code></pre><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RR@1",
    stored: "<ul><li>Pw</li><li><hr><hr></li><li>Nw</li></ul>",
    place: "RR@1",
    command: "Heading 2",
    write: "<ul><li>Pw</li><li><hr /><h2></h2><hr /></li><li>Nw</li></ul>",
    caret: "element:heading@0",
    typed: "<ul><li>Pw</li><li><hr /><h2>k</h2><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RR@1",
    stored: "<ul><li>Pw</li><li><hr><hr></li><li>Nw</li></ul>",
    place: "RR@1",
    command: "Paragraph",
    write: null,
    caret: "element:listitem@1",
    typed: "<ul><li>Pw</li><li><hr />k<hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RR@1",
    stored: "<ul><li>Pw</li><li><hr><hr></li><li>Nw</li></ul>",
    place: "RR@1",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><hr /><blockquote></blockquote><hr /></li><li>Nw</li></ul>",
    caret: "element:quote@0",
    typed:
      "<ul><li>Pw</li><li><hr /><blockquote>k</blockquote><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RR@2",
    stored: "<ul><li>Pw</li><li><hr><hr></li><li>Nw</li></ul>",
    place: "RR@2",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><hr /><hr /><pre><code></code></pre></li><li>Nw</li></ul>",
    caret: "element:code@0",
    typed:
      "<ul><li>Pw</li><li><hr /><hr /><pre><code>k</code></pre></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RR@2",
    stored: "<ul><li>Pw</li><li><hr><hr></li><li>Nw</li></ul>",
    place: "RR@2",
    command: "Heading 2",
    write: "<ul><li>Pw</li><li><hr /><hr /><h2></h2></li><li>Nw</li></ul>",
    caret: "element:heading@0",
    typed: "<ul><li>Pw</li><li><hr /><hr /><h2>k</h2></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RR@2",
    stored: "<ul><li>Pw</li><li><hr><hr></li><li>Nw</li></ul>",
    place: "RR@2",
    command: "Paragraph",
    write: null,
    caret: "element:listitem@2",
    typed: "<ul><li>Pw</li><li><hr /><hr />k</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RR@2",
    stored: "<ul><li>Pw</li><li><hr><hr></li><li>Nw</li></ul>",
    place: "RR@2",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><hr /><hr /><blockquote></blockquote></li><li>Nw</li></ul>",
    caret: "element:quote@0",
    typed:
      "<ul><li>Pw</li><li><hr /><hr /><blockquote>k</blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RT@0",
    stored: "<ul><li>Pw</li><li><hr>T1w</li><li>Nw</li></ul>",
    place: "RT@0",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><pre><code></code></pre><hr />T1w</li><li>Nw</li></ul>",
    caret: "element:code@0",
    typed:
      "<ul><li>Pw</li><li><pre><code>k</code></pre><hr />T1w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RT@0",
    stored: "<ul><li>Pw</li><li><hr>T1w</li><li>Nw</li></ul>",
    place: "RT@0",
    command: "Heading 2",
    write: "<ul><li>Pw</li><li><h2></h2><hr />T1w</li><li>Nw</li></ul>",
    caret: "element:heading@0",
    typed: "<ul><li>Pw</li><li><h2>k</h2><hr />T1w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RT@0",
    stored: "<ul><li>Pw</li><li><hr>T1w</li><li>Nw</li></ul>",
    place: "RT@0",
    command: "Paragraph",
    write: null,
    caret: "element:listitem@0",
    typed: "<ul><li>Pw</li><li>k<hr />T1w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RT@0",
    stored: "<ul><li>Pw</li><li><hr>T1w</li><li>Nw</li></ul>",
    place: "RT@0",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><blockquote></blockquote><hr />T1w</li><li>Nw</li></ul>",
    caret: "element:quote@0",
    typed:
      "<ul><li>Pw</li><li><blockquote>k</blockquote><hr />T1w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RT@1",
    stored: "<ul><li>Pw</li><li><hr>T1w</li><li>Nw</li></ul>",
    place: "RT@1",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><hr /><pre><code>T1w</code></pre></li><li>Nw</li></ul>",
    caret: "text:T1w@0",
    typed:
      "<ul><li>Pw</li><li><hr /><pre><code>kT1w</code></pre></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RT@1",
    stored: "<ul><li>Pw</li><li><hr>T1w</li><li>Nw</li></ul>",
    place: "RT@1",
    command: "Heading 2",
    write: "<ul><li>Pw</li><li><hr /><h2>T1w</h2></li><li>Nw</li></ul>",
    caret: "text:T1w@0",
    typed: "<ul><li>Pw</li><li><hr /><h2>kT1w</h2></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RT@1",
    stored: "<ul><li>Pw</li><li><hr>T1w</li><li>Nw</li></ul>",
    place: "RT@1",
    command: "Paragraph",
    write: null,
    caret: "text:T1w@0",
    typed: "<ul><li>Pw</li><li><hr />kT1w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RT@1",
    stored: "<ul><li>Pw</li><li><hr>T1w</li><li>Nw</li></ul>",
    place: "RT@1",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><hr /><blockquote>T1w</blockquote></li><li>Nw</li></ul>",
    caret: "text:T1w@0",
    typed:
      "<ul><li>Pw</li><li><hr /><blockquote>kT1w</blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RT@1",
    stored: "<ul><li>Pw</li><li><hr>T1w</li><li>Nw</li></ul>",
    place: "RT@1",
    command: "list off",
    write: "<p>Pw</p><hr /><p>T1w</p><p>Nw</p>",
    caret: "text:T1w@0",
    typed: "<p>Pw</p><hr /><p>kT1w</p><p>Nw</p>",
    by: "control",
  },
  {
    point: "RT@2",
    stored: "<ul><li>Pw</li><li><hr>T1w</li><li>Nw</li></ul>",
    place: "RT@2",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><hr /><pre><code>T1w</code></pre></li><li>Nw</li></ul>",
    caret: "text:T1w@3",
    typed:
      "<ul><li>Pw</li><li><hr /><pre><code>T1wk</code></pre></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RT@2",
    stored: "<ul><li>Pw</li><li><hr>T1w</li><li>Nw</li></ul>",
    place: "RT@2",
    command: "Heading 2",
    write: "<ul><li>Pw</li><li><hr /><h2>T1w</h2></li><li>Nw</li></ul>",
    caret: "text:T1w@3",
    typed: "<ul><li>Pw</li><li><hr /><h2>T1wk</h2></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RT@2",
    stored: "<ul><li>Pw</li><li><hr>T1w</li><li>Nw</li></ul>",
    place: "RT@2",
    command: "Paragraph",
    write: null,
    caret: "text:T1w@3",
    typed: "<ul><li>Pw</li><li><hr />T1wk</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RT@2",
    stored: "<ul><li>Pw</li><li><hr>T1w</li><li>Nw</li></ul>",
    place: "RT@2",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><hr /><blockquote>T1w</blockquote></li><li>Nw</li></ul>",
    caret: "text:T1w@3",
    typed:
      "<ul><li>Pw</li><li><hr /><blockquote>T1wk</blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "RT@2",
    stored: "<ul><li>Pw</li><li><hr>T1w</li><li>Nw</li></ul>",
    place: "RT@2",
    command: "list off",
    write: "<p>Pw</p><hr /><p>T1w</p><p>Nw</p>",
    caret: "text:T1w@3",
    typed: "<p>Pw</p><hr /><p>T1wk</p><p>Nw</p>",
    by: "control",
  },
  {
    point: "TC@1",
    stored:
      "<ul><li>Pw</li><li>T0w<pre><code>C1w</code></pre></li><li>Nw</li></ul>",
    place: "TC@1",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><pre><code>T0w</code></pre><pre><code>C1w</code></pre></li><li>Nw</li></ul>",
    caret: "text:T0w@3",
    typed:
      "<ul><li>Pw</li><li><pre><code>T0wk</code></pre><pre><code>C1w</code></pre></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TC@1",
    stored:
      "<ul><li>Pw</li><li>T0w<pre><code>C1w</code></pre></li><li>Nw</li></ul>",
    place: "TC@1",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><h2>T0w</h2><pre><code>C1w</code></pre></li><li>Nw</li></ul>",
    caret: "text:T0w@3",
    typed:
      "<ul><li>Pw</li><li><h2>T0wk</h2><pre><code>C1w</code></pre></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TC@1",
    stored:
      "<ul><li>Pw</li><li>T0w<pre><code>C1w</code></pre></li><li>Nw</li></ul>",
    place: "TC@1",
    command: "Paragraph",
    write: null,
    caret: "text:T0w@3",
    typed:
      "<ul><li>Pw</li><li>T0wk<pre><code>C1w</code></pre></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TC@1",
    stored:
      "<ul><li>Pw</li><li>T0w<pre><code>C1w</code></pre></li><li>Nw</li></ul>",
    place: "TC@1",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><blockquote>T0w</blockquote><pre><code>C1w</code></pre></li><li>Nw</li></ul>",
    caret: "text:T0w@3",
    typed:
      "<ul><li>Pw</li><li><blockquote>T0wk</blockquote><pre><code>C1w</code></pre></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TC@1",
    stored:
      "<ul><li>Pw</li><li>T0w<pre><code>C1w</code></pre></li><li>Nw</li></ul>",
    place: "TC@1",
    command: "list off",
    write: "<p>Pw</p><p>T0w</p><pre><code>C1w</code></pre><p>Nw</p>",
    caret: "text:T0w@3",
    typed: "<p>Pw</p><p>T0wk</p><pre><code>C1w</code></pre><p>Nw</p>",
    by: "control",
  },
  {
    point: "TH@1",
    stored: "<ul><li>Pw</li><li>T0w<h3>H1w</h3></li><li>Nw</li></ul>",
    place: "TH@1",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><pre><code>T0w</code></pre><h3>H1w</h3></li><li>Nw</li></ul>",
    caret: "text:T0w@3",
    typed:
      "<ul><li>Pw</li><li><pre><code>T0wk</code></pre><h3>H1w</h3></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TH@1",
    stored: "<ul><li>Pw</li><li>T0w<h3>H1w</h3></li><li>Nw</li></ul>",
    place: "TH@1",
    command: "Heading 2",
    write: "<ul><li>Pw</li><li><h2>T0w</h2><h3>H1w</h3></li><li>Nw</li></ul>",
    caret: "text:T0w@3",
    typed: "<ul><li>Pw</li><li><h2>T0wk</h2><h3>H1w</h3></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TH@1",
    stored: "<ul><li>Pw</li><li>T0w<h3>H1w</h3></li><li>Nw</li></ul>",
    place: "TH@1",
    command: "Paragraph",
    write: null,
    caret: "text:T0w@3",
    typed: "<ul><li>Pw</li><li>T0wk<h3>H1w</h3></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TH@1",
    stored: "<ul><li>Pw</li><li>T0w<h3>H1w</h3></li><li>Nw</li></ul>",
    place: "TH@1",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><blockquote>T0w</blockquote><h3>H1w</h3></li><li>Nw</li></ul>",
    caret: "text:T0w@3",
    typed:
      "<ul><li>Pw</li><li><blockquote>T0wk</blockquote><h3>H1w</h3></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TH@1",
    stored: "<ul><li>Pw</li><li>T0w<h3>H1w</h3></li><li>Nw</li></ul>",
    place: "TH@1",
    command: "list off",
    write: "<p>Pw</p><p>T0w</p><h3>H1w</h3><p>Nw</p>",
    caret: "text:T0w@3",
    typed: "<p>Pw</p><p>T0wk</p><h3>H1w</h3><p>Nw</p>",
    by: "control",
  },
  {
    point: "TQ@1",
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "TQ@1",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><pre><code>T0w</code></pre><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:T0w@3",
    typed:
      "<ul><li>Pw</li><li><pre><code>T0wk</code></pre><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TQ@1",
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "TQ@1",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><h2>T0w</h2><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:T0w@3",
    typed:
      "<ul><li>Pw</li><li><h2>T0wk</h2><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TQ@1",
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "TQ@1",
    command: "Paragraph",
    write: null,
    caret: "text:T0w@3",
    typed:
      "<ul><li>Pw</li><li>T0wk<blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TQ@1",
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "TQ@1",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><blockquote>T0w</blockquote><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    caret: "text:T0w@3",
    typed:
      "<ul><li>Pw</li><li><blockquote>T0wk</blockquote><blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TQ@1",
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote></li><li>Nw</li></ul>",
    place: "TQ@1",
    command: "list off",
    write: "<p>Pw</p><p>T0w</p><blockquote><p>Q1w</p></blockquote><p>Nw</p>",
    caret: "text:T0w@3",
    typed: "<p>Pw</p><p>T0wk</p><blockquote><p>Q1w</p></blockquote><p>Nw</p>",
    by: "control",
  },
  {
    point: "TQT el1",
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "TQT el1",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><pre><code>T0w</code></pre><blockquote><p>Q1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    caret: "text:T0w@3",
    typed:
      "<ul><li>Pw</li><li><pre><code>T0wk</code></pre><blockquote><p>Q1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TQT el1",
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "TQT el1",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li><h2>T0w</h2><blockquote><p>Q1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    caret: "text:T0w@3",
    typed:
      "<ul><li>Pw</li><li><h2>T0wk</h2><blockquote><p>Q1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TQT el1",
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "TQT el1",
    command: "Paragraph",
    write: null,
    caret: "text:T0w@3",
    typed:
      "<ul><li>Pw</li><li>T0wk<blockquote><p>Q1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TQT el1",
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "TQT el1",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><blockquote>T0w</blockquote><blockquote><p>Q1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    caret: "text:T0w@3",
    typed:
      "<ul><li>Pw</li><li><blockquote>T0wk</blockquote><blockquote><p>Q1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TQT el1",
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "TQT el1",
    command: "list off",
    write:
      "<p>Pw</p><p>T0w</p><blockquote><p>Q1w</p></blockquote><p>T2w</p><p>Nw</p>",
    caret: "text:T0w@3",
    typed:
      "<p>Pw</p><p>T0wk</p><blockquote><p>Q1w</p></blockquote><p>T2w</p><p>Nw</p>",
    by: "control",
  },
  {
    point: "TQT el2",
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "TQT el2",
    command: "Code",
    write:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote><pre><code>T2w</code></pre></li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote><pre><code>kT2w</code></pre></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TQT el2",
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "TQT el2",
    command: "Heading 2",
    write:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote><h2>T2w</h2></li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote><h2>kT2w</h2></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TQT el2",
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "TQT el2",
    command: "Paragraph",
    write: null,
    caret: "text:T2w@0",
    typed:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote>kT2w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TQT el2",
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "TQT el2",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote><blockquote>T2w</blockquote></li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote><blockquote>kT2w</blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TQT el2",
    stored:
      "<ul><li>Pw</li><li>T0w<blockquote><p>Q1w</p></blockquote>T2w</li><li>Nw</li></ul>",
    place: "TQT el2",
    command: "list off",
    write:
      "<p>Pw</p><p>T0w</p><blockquote><p>Q1w</p></blockquote><p>T2w</p><p>Nw</p>",
    caret: "text:T2w@0",
    typed:
      "<p>Pw</p><p>T0w</p><blockquote><p>Q1w</p></blockquote><p>kT2w</p><p>Nw</p>",
    by: "control",
  },
  {
    point: "TR@0",
    stored: "<ul><li>Pw</li><li>T0w<hr></li><li>Nw</li></ul>",
    place: "TR@0",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><pre><code>T0w</code></pre><hr /></li><li>Nw</li></ul>",
    caret: "text:T0w@0",
    typed:
      "<ul><li>Pw</li><li><pre><code>kT0w</code></pre><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TR@0",
    stored: "<ul><li>Pw</li><li>T0w<hr></li><li>Nw</li></ul>",
    place: "TR@0",
    command: "Heading 2",
    write: "<ul><li>Pw</li><li><h2>T0w</h2><hr /></li><li>Nw</li></ul>",
    caret: "text:T0w@0",
    typed: "<ul><li>Pw</li><li><h2>kT0w</h2><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TR@0",
    stored: "<ul><li>Pw</li><li>T0w<hr></li><li>Nw</li></ul>",
    place: "TR@0",
    command: "Paragraph",
    write: null,
    caret: "text:T0w@0",
    typed: "<ul><li>Pw</li><li>kT0w<hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TR@0",
    stored: "<ul><li>Pw</li><li>T0w<hr></li><li>Nw</li></ul>",
    place: "TR@0",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><blockquote>T0w</blockquote><hr /></li><li>Nw</li></ul>",
    caret: "text:T0w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote>kT0w</blockquote><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TR@0",
    stored: "<ul><li>Pw</li><li>T0w<hr></li><li>Nw</li></ul>",
    place: "TR@0",
    command: "list off",
    write: "<p>Pw</p><p>T0w</p><hr /><p>Nw</p>",
    caret: "text:T0w@0",
    typed: "<p>Pw</p><p>kT0w</p><hr /><p>Nw</p>",
    by: "control",
  },
  {
    point: "TR@1",
    stored: "<ul><li>Pw</li><li>T0w<hr></li><li>Nw</li></ul>",
    place: "TR@1",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><pre><code>T0w</code></pre><hr /></li><li>Nw</li></ul>",
    caret: "text:T0w@3",
    typed:
      "<ul><li>Pw</li><li><pre><code>T0wk</code></pre><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TR@1",
    stored: "<ul><li>Pw</li><li>T0w<hr></li><li>Nw</li></ul>",
    place: "TR@1",
    command: "Heading 2",
    write: "<ul><li>Pw</li><li><h2>T0w</h2><hr /></li><li>Nw</li></ul>",
    caret: "text:T0w@3",
    typed: "<ul><li>Pw</li><li><h2>T0wk</h2><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TR@1",
    stored: "<ul><li>Pw</li><li>T0w<hr></li><li>Nw</li></ul>",
    place: "TR@1",
    command: "Paragraph",
    write: null,
    caret: "text:T0w@3",
    typed: "<ul><li>Pw</li><li>T0wk<hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TR@1",
    stored: "<ul><li>Pw</li><li>T0w<hr></li><li>Nw</li></ul>",
    place: "TR@1",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><blockquote>T0w</blockquote><hr /></li><li>Nw</li></ul>",
    caret: "text:T0w@3",
    typed:
      "<ul><li>Pw</li><li><blockquote>T0wk</blockquote><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TR@1",
    stored: "<ul><li>Pw</li><li>T0w<hr></li><li>Nw</li></ul>",
    place: "TR@1",
    command: "list off",
    write: "<p>Pw</p><p>T0w</p><hr /><p>Nw</p>",
    caret: "text:T0w@3",
    typed: "<p>Pw</p><p>T0wk</p><hr /><p>Nw</p>",
    by: "control",
  },
  {
    point: "TR@2",
    stored: "<ul><li>Pw</li><li>T0w<hr></li><li>Nw</li></ul>",
    place: "TR@2",
    command: "Code",
    write:
      "<ul><li>Pw</li><li>T0w<hr /><pre><code></code></pre></li><li>Nw</li></ul>",
    caret: "element:code@0",
    typed:
      "<ul><li>Pw</li><li>T0w<hr /><pre><code>k</code></pre></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TR@2",
    stored: "<ul><li>Pw</li><li>T0w<hr></li><li>Nw</li></ul>",
    place: "TR@2",
    command: "Heading 2",
    write: "<ul><li>Pw</li><li>T0w<hr /><h2></h2></li><li>Nw</li></ul>",
    caret: "element:heading@0",
    typed: "<ul><li>Pw</li><li>T0w<hr /><h2>k</h2></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TR@2",
    stored: "<ul><li>Pw</li><li>T0w<hr></li><li>Nw</li></ul>",
    place: "TR@2",
    command: "Paragraph",
    write: null,
    caret: "element:listitem@2",
    typed: "<ul><li>Pw</li><li>T0w<hr />k</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TR@2",
    stored: "<ul><li>Pw</li><li>T0w<hr></li><li>Nw</li></ul>",
    place: "TR@2",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li>T0w<hr /><blockquote></blockquote></li><li>Nw</li></ul>",
    caret: "element:quote@0",
    typed:
      "<ul><li>Pw</li><li>T0w<hr /><blockquote>k</blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TRT@0",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    place: "TRT@0",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><pre><code>T0w</code></pre><hr />T2w</li><li>Nw</li></ul>",
    caret: "text:T0w@0",
    typed:
      "<ul><li>Pw</li><li><pre><code>kT0w</code></pre><hr />T2w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TRT@0",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    place: "TRT@0",
    command: "Heading 2",
    write: "<ul><li>Pw</li><li><h2>T0w</h2><hr />T2w</li><li>Nw</li></ul>",
    caret: "text:T0w@0",
    typed: "<ul><li>Pw</li><li><h2>kT0w</h2><hr />T2w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TRT@0",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    place: "TRT@0",
    command: "Paragraph",
    write: null,
    caret: "text:T0w@0",
    typed: "<ul><li>Pw</li><li>kT0w<hr />T2w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TRT@0",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    place: "TRT@0",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><blockquote>T0w</blockquote><hr />T2w</li><li>Nw</li></ul>",
    caret: "text:T0w@0",
    typed:
      "<ul><li>Pw</li><li><blockquote>kT0w</blockquote><hr />T2w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TRT@0",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    place: "TRT@0",
    command: "list off",
    write: "<p>Pw</p><p>T0w</p><hr /><p>T2w</p><p>Nw</p>",
    caret: "text:T0w@0",
    typed: "<p>Pw</p><p>kT0w</p><hr /><p>T2w</p><p>Nw</p>",
    by: "control",
  },
  {
    point: "TRT@1",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    place: "TRT@1",
    command: "Code",
    write:
      "<ul><li>Pw</li><li><pre><code>T0w</code></pre><hr />T2w</li><li>Nw</li></ul>",
    caret: "text:T0w@3",
    typed:
      "<ul><li>Pw</li><li><pre><code>T0wk</code></pre><hr />T2w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TRT@1",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    place: "TRT@1",
    command: "Heading 2",
    write: "<ul><li>Pw</li><li><h2>T0w</h2><hr />T2w</li><li>Nw</li></ul>",
    caret: "text:T0w@3",
    typed: "<ul><li>Pw</li><li><h2>T0wk</h2><hr />T2w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TRT@1",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    place: "TRT@1",
    command: "Paragraph",
    write: null,
    caret: "text:T0w@3",
    typed: "<ul><li>Pw</li><li>T0wk<hr />T2w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TRT@1",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    place: "TRT@1",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li><blockquote>T0w</blockquote><hr />T2w</li><li>Nw</li></ul>",
    caret: "text:T0w@3",
    typed:
      "<ul><li>Pw</li><li><blockquote>T0wk</blockquote><hr />T2w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TRT@1",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    place: "TRT@1",
    command: "list off",
    write: "<p>Pw</p><p>T0w</p><hr /><p>T2w</p><p>Nw</p>",
    caret: "text:T0w@3",
    typed: "<p>Pw</p><p>T0wk</p><hr /><p>T2w</p><p>Nw</p>",
    by: "control",
  },
  {
    point: "TRT@2",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    place: "TRT@2",
    command: "Code",
    write:
      "<ul><li>Pw</li><li>T0w<hr /><pre><code>T2w</code></pre></li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed:
      "<ul><li>Pw</li><li>T0w<hr /><pre><code>kT2w</code></pre></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TRT@2",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    place: "TRT@2",
    command: "Heading 2",
    write: "<ul><li>Pw</li><li>T0w<hr /><h2>T2w</h2></li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed: "<ul><li>Pw</li><li>T0w<hr /><h2>kT2w</h2></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TRT@2",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    place: "TRT@2",
    command: "Paragraph",
    write: null,
    caret: "text:T2w@0",
    typed: "<ul><li>Pw</li><li>T0w<hr />kT2w</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TRT@2",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    place: "TRT@2",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li>T0w<hr /><blockquote>T2w</blockquote></li><li>Nw</li></ul>",
    caret: "text:T2w@0",
    typed:
      "<ul><li>Pw</li><li>T0w<hr /><blockquote>kT2w</blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TRT@2",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    place: "TRT@2",
    command: "list off",
    write: "<p>Pw</p><p>T0w</p><hr /><p>T2w</p><p>Nw</p>",
    caret: "text:T2w@0",
    typed: "<p>Pw</p><p>T0w</p><hr /><p>kT2w</p><p>Nw</p>",
    by: "control",
  },
  {
    point: "TRT@3",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    place: "TRT@3",
    command: "Code",
    write:
      "<ul><li>Pw</li><li>T0w<hr /><pre><code>T2w</code></pre></li><li>Nw</li></ul>",
    caret: "text:T2w@3",
    typed:
      "<ul><li>Pw</li><li>T0w<hr /><pre><code>T2wk</code></pre></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TRT@3",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    place: "TRT@3",
    command: "Heading 2",
    write: "<ul><li>Pw</li><li>T0w<hr /><h2>T2w</h2></li><li>Nw</li></ul>",
    caret: "text:T2w@3",
    typed: "<ul><li>Pw</li><li>T0w<hr /><h2>T2wk</h2></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TRT@3",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    place: "TRT@3",
    command: "Paragraph",
    write: null,
    caret: "text:T2w@3",
    typed: "<ul><li>Pw</li><li>T0w<hr />T2wk</li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TRT@3",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    place: "TRT@3",
    command: "Quote",
    write:
      "<ul><li>Pw</li><li>T0w<hr /><blockquote>T2w</blockquote></li><li>Nw</li></ul>",
    caret: "text:T2w@3",
    typed:
      "<ul><li>Pw</li><li>T0w<hr /><blockquote>T2wk</blockquote></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "TRT@3",
    stored: "<ul><li>Pw</li><li>T0w<hr>T2w</li><li>Nw</li></ul>",
    place: "TRT@3",
    command: "list off",
    write: "<p>Pw</p><p>T0w</p><hr /><p>T2w</p><p>Nw</p>",
    caret: "text:T2w@3",
    typed: "<p>Pw</p><p>T0w</p><hr /><p>T2wk</p><p>Nw</p>",
    by: "control",
  },
  {
    point: "root el1",
    stored: "<blockquote>X1w<p>X2w</p></blockquote>",
    place: "root el1",
    command: "Code",
    write: "<blockquote><pre><code>X1w</code></pre><p>X2w</p></blockquote>",
    caret: "text:X1w@3",
    typed: "<blockquote><pre><code>X1wk</code></pre><p>X2w</p></blockquote>",
    by: "control",
  },
  {
    point: "root el1",
    stored: "<blockquote>X1w<p>X2w</p></blockquote>",
    place: "root el1",
    command: "Heading 2",
    write: "<blockquote><h2>X1w</h2><p>X2w</p></blockquote>",
    caret: "text:X1w@3",
    typed: "<blockquote><h2>X1wk</h2><p>X2w</p></blockquote>",
    by: "control",
  },
  {
    point: "root el1",
    stored: "<blockquote>X1w<p>X2w</p></blockquote>",
    place: "root el1",
    command: "Paragraph",
    write: "<p>X1w</p><p>X2w</p>",
    caret: "text:X1w@3",
    typed: "<p>X1wk</p><p>X2w</p>",
    by: "control",
  },
  {
    point: "root el1",
    stored: "<blockquote>X1w<p>X2w</p></blockquote>",
    place: "root el1",
    command: "Quote",
    write: null,
    caret: "text:X1w@3",
    typed: "<blockquote>X1wk<p>X2w</p></blockquote>",
    by: "control",
  },
  {
    point: "root el1",
    stored: "<blockquote>X1w<p>X2w</p></blockquote>",
    place: "root el1",
    command: "list off",
    write: "<ul><li>X1w</li></ul><blockquote><p>X2w</p></blockquote>",
    caret: "text:X1w@3",
    typed: "<ul><li>X1wk</li></ul><blockquote><p>X2w</p></blockquote>",
    by: "control",
  },
  {
    point: "root list, after a quote, before a rule",
    stored: "<ul><li>Pw</li></ul><blockquote><p>Q0w</p></blockquote><hr>",
    place: "before the rule",
    command: "Code",
    write:
      "<ul><li>Pw</li></ul><blockquote><pre><code>Q0w</code></pre></blockquote><hr />",
    caret: "text:Q0w@3",
    typed:
      "<ul><li>Pw</li></ul><blockquote><pre><code>Q0wk</code></pre></blockquote><hr />",
    by: "T9 at the moved caret",
  },
  {
    point: "root list, after a quote, before a rule",
    stored: "<ul><li>Pw</li></ul><blockquote><p>Q0w</p></blockquote><hr>",
    place: "before the rule",
    command: "Heading 2",
    write: "<ul><li>Pw</li></ul><blockquote><h2>Q0w</h2></blockquote><hr />",
    caret: "text:Q0w@3",
    typed: "<ul><li>Pw</li></ul><blockquote><h2>Q0wk</h2></blockquote><hr />",
    by: "T9 at the moved caret",
  },
  {
    point: "root list, after a quote, before a rule",
    stored: "<ul><li>Pw</li></ul><blockquote><p>Q0w</p></blockquote><hr>",
    place: "before the rule",
    command: "Quote",
    write: null,
    caret: "text:Q0w@3",
    typed: "<ul><li>Pw</li></ul><blockquote><p>Q0wk</p></blockquote><hr />",
    by: "T9 at the moved caret",
  },
  {
    point: "root list, after a quote, before a rule",
    stored: "<ul><li>Pw</li></ul><blockquote><p>Q0w</p></blockquote><hr>",
    place: "before the rule",
    command: "list off",
    write: "<ul><li>Pw</li><li>Q0w</li></ul><hr />",
    caret: "text:Q0w@3",
    typed: "<ul><li>Pw</li><li>Q0wk</li></ul><hr />",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a heading, before a rule",
    stored: "<h3>H0w</h3><hr><p>T2w</p>",
    place: "before the rule",
    command: "Code",
    write: "<pre><code>H0w</code></pre><hr /><p>T2w</p>",
    caret: "text:H0w@3",
    typed: "<pre><code>H0wk</code></pre><hr /><p>T2w</p>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a heading, before a rule",
    stored: "<h3>H0w</h3><hr><p>T2w</p>",
    place: "before the rule",
    command: "Heading 2",
    write: "<h2>H0w</h2><hr /><p>T2w</p>",
    caret: "text:H0w@3",
    typed: "<h2>H0wk</h2><hr /><p>T2w</p>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a heading, before a rule",
    stored: "<h3>H0w</h3><hr><p>T2w</p>",
    place: "before the rule",
    command: "Paragraph",
    write: "<p>H0w</p><hr /><p>T2w</p>",
    caret: "text:H0w@3",
    typed: "<p>H0wk</p><hr /><p>T2w</p>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a heading, before a rule",
    stored: "<h3>H0w</h3><hr><p>T2w</p>",
    place: "before the rule",
    command: "Quote",
    write: "<blockquote>H0w</blockquote><hr /><p>T2w</p>",
    caret: "text:H0w@3",
    typed: "<blockquote>H0wk</blockquote><hr /><p>T2w</p>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a heading, before a rule",
    stored: "<h3>H0w</h3><hr><p>T2w</p>",
    place: "before the rule",
    command: "list off",
    write: "<ul><li>H0w</li></ul><hr /><p>T2w</p>",
    caret: "text:H0w@3",
    typed: "<ul><li>H0wk</li></ul><hr /><p>T2w</p>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a quote, before a rule",
    stored: "<blockquote><p>Q0w</p></blockquote><hr><p>T2w</p>",
    place: "before the rule",
    command: "Code",
    write:
      "<blockquote><pre><code>Q0w</code></pre></blockquote><hr /><p>T2w</p>",
    caret: "text:Q0w@3",
    typed:
      "<blockquote><pre><code>Q0wk</code></pre></blockquote><hr /><p>T2w</p>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a quote, before a rule",
    stored: "<blockquote><p>Q0w</p></blockquote><hr><p>T2w</p>",
    place: "before the rule",
    command: "Heading 2",
    write: "<blockquote><h2>Q0w</h2></blockquote><hr /><p>T2w</p>",
    caret: "text:Q0w@3",
    typed: "<blockquote><h2>Q0wk</h2></blockquote><hr /><p>T2w</p>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a quote, before a rule",
    stored: "<blockquote><p>Q0w</p></blockquote><hr><p>T2w</p>",
    place: "before the rule",
    command: "Quote",
    write: null,
    caret: "text:Q0w@3",
    typed: "<blockquote><p>Q0wk</p></blockquote><hr /><p>T2w</p>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a quote, before a rule",
    stored: "<blockquote><p>Q0w</p></blockquote><hr><p>T2w</p>",
    place: "before the rule",
    command: "list off",
    write: "<ul><li>Q0w</li></ul><hr /><p>T2w</p>",
    caret: "text:Q0w@3",
    typed: "<ul><li>Q0wk</li></ul><hr /><p>T2w</p>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a rule, before a heading",
    stored: "<p>T0w</p><hr><h3>H2w</h3>",
    place: "after the rule",
    command: "Code",
    write: "<p>T0w</p><hr /><pre><code>H2w</code></pre>",
    caret: "text:H2w@0",
    typed: "<p>T0w</p><hr /><pre><code>kH2w</code></pre>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a rule, before a heading",
    stored: "<p>T0w</p><hr><h3>H2w</h3>",
    place: "after the rule",
    command: "Heading 2",
    write: "<p>T0w</p><hr /><h2>H2w</h2>",
    caret: "text:H2w@0",
    typed: "<p>T0w</p><hr /><h2>kH2w</h2>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a rule, before a heading",
    stored: "<p>T0w</p><hr><h3>H2w</h3>",
    place: "after the rule",
    command: "Paragraph",
    write: "<p>T0w</p><hr /><p>H2w</p>",
    caret: "text:H2w@0",
    typed: "<p>T0w</p><hr /><p>kH2w</p>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a rule, before a heading",
    stored: "<p>T0w</p><hr><h3>H2w</h3>",
    place: "after the rule",
    command: "Quote",
    write: "<p>T0w</p><hr /><blockquote>H2w</blockquote>",
    caret: "text:H2w@0",
    typed: "<p>T0w</p><hr /><blockquote>kH2w</blockquote>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a rule, before a heading",
    stored: "<p>T0w</p><hr><h3>H2w</h3>",
    place: "after the rule",
    command: "list off",
    write: "<p>T0w</p><hr /><ul><li>H2w</li></ul>",
    caret: "text:H2w@0",
    typed: "<p>T0w</p><hr /><ul><li>kH2w</li></ul>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a rule, before a quote",
    stored: "<p>T0w</p><hr><blockquote><p>Q2w</p></blockquote>",
    place: "after the rule",
    command: "Code",
    write:
      "<p>T0w</p><hr /><blockquote><pre><code>Q2w</code></pre></blockquote>",
    caret: "text:Q2w@0",
    typed:
      "<p>T0w</p><hr /><blockquote><pre><code>kQ2w</code></pre></blockquote>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a rule, before a quote",
    stored: "<p>T0w</p><hr><blockquote><p>Q2w</p></blockquote>",
    place: "after the rule",
    command: "Heading 2",
    write: "<p>T0w</p><hr /><blockquote><h2>Q2w</h2></blockquote>",
    caret: "text:Q2w@0",
    typed: "<p>T0w</p><hr /><blockquote><h2>kQ2w</h2></blockquote>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a rule, before a quote",
    stored: "<p>T0w</p><hr><blockquote><p>Q2w</p></blockquote>",
    place: "after the rule",
    command: "Quote",
    write: null,
    caret: "text:Q2w@0",
    typed: "<p>T0w</p><hr /><blockquote><p>kQ2w</p></blockquote>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a rule, before a quote",
    stored: "<p>T0w</p><hr><blockquote><p>Q2w</p></blockquote>",
    place: "after the rule",
    command: "list off",
    write: "<p>T0w</p><hr /><ul><li>Q2w</li></ul>",
    caret: "text:Q2w@0",
    typed: "<p>T0w</p><hr /><ul><li>kQ2w</li></ul>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a rule, before code",
    stored: "<p>T0w</p><hr><pre><code>C2w</code></pre>",
    place: "after the rule",
    command: "Code",
    write: null,
    caret: "text:C2w@0",
    typed: "<p>T0w</p><hr /><pre><code>kC2w</code></pre>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a rule, before code",
    stored: "<p>T0w</p><hr><pre><code>C2w</code></pre>",
    place: "after the rule",
    command: "Heading 2",
    write: "<p>T0w</p><hr /><h2>C2w</h2>",
    caret: "text:C2w@0",
    typed: "<p>T0w</p><hr /><h2>kC2w</h2>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a rule, before code",
    stored: "<p>T0w</p><hr><pre><code>C2w</code></pre>",
    place: "after the rule",
    command: "Paragraph",
    write: "<p>T0w</p><hr /><p>C2w</p>",
    caret: "text:C2w@0",
    typed: "<p>T0w</p><hr /><p>kC2w</p>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a rule, before code",
    stored: "<p>T0w</p><hr><pre><code>C2w</code></pre>",
    place: "after the rule",
    command: "Quote",
    write: "<p>T0w</p><hr /><blockquote>C2w</blockquote>",
    caret: "text:C2w@0",
    typed: "<p>T0w</p><hr /><blockquote>kC2w</blockquote>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after a rule, before code",
    stored: "<p>T0w</p><hr><pre><code>C2w</code></pre>",
    place: "after the rule",
    command: "list off",
    write: "<p>T0w</p><hr /><ul><li>C2w</li></ul>",
    caret: "text:C2w@0",
    typed: "<p>T0w</p><hr /><ul><li>kC2w</li></ul>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after code, before a rule",
    stored: "<pre><code>C0w</code></pre><hr><p>T2w</p>",
    place: "before the rule",
    command: "Code",
    write: null,
    caret: "text:C0w@3",
    typed: "<pre><code>C0wk</code></pre><hr /><p>T2w</p>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after code, before a rule",
    stored: "<pre><code>C0w</code></pre><hr><p>T2w</p>",
    place: "before the rule",
    command: "Heading 2",
    write: "<h2>C0w</h2><hr /><p>T2w</p>",
    caret: "text:C0w@3",
    typed: "<h2>C0wk</h2><hr /><p>T2w</p>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after code, before a rule",
    stored: "<pre><code>C0w</code></pre><hr><p>T2w</p>",
    place: "before the rule",
    command: "Paragraph",
    write: "<p>C0w</p><hr /><p>T2w</p>",
    caret: "text:C0w@3",
    typed: "<p>C0wk</p><hr /><p>T2w</p>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after code, before a rule",
    stored: "<pre><code>C0w</code></pre><hr><p>T2w</p>",
    place: "before the rule",
    command: "Quote",
    write: "<blockquote>C0w</blockquote><hr /><p>T2w</p>",
    caret: "text:C0w@3",
    typed: "<blockquote>C0wk</blockquote><hr /><p>T2w</p>",
    by: "T9 at the moved caret",
  },
  {
    point: "root, after code, before a rule",
    stored: "<pre><code>C0w</code></pre><hr><p>T2w</p>",
    place: "before the rule",
    command: "list off",
    write: "<ul><li>C0w</li></ul><hr /><p>T2w</p>",
    caret: "text:C0w@3",
    typed: "<ul><li>C0wk</li></ul><hr /><p>T2w</p>",
    by: "T9 at the moved caret",
  },
];

/** T11: Link, Image and Divider at the start of a line after a line break. */
export const T11_CELLS: ConvertedCell[] = [
  {
    point: "heading, a line after a break",
    stored: "<h2>H0w<br>H1w</h2>",
    place: "click in H1w@0",
    command: "Divider",
    write: "<h2>H0w<br /></h2><hr /><h2>H1w</h2>",
    caret: "text:H1w@0",
    typed: "<h2>H0w<br /></h2><hr /><h2>kH1w</h2>",
    by: "control",
  },
  {
    point: "heading, a line after a break",
    stored: "<h2>H0w<br>H1w</h2>",
    place: "click in H1w@0",
    command: "Image",
    write: "<h2>H0w<br /><img />H1w</h2>",
    caret: "text:H1w@0",
    typed: "<h2>H0w<br /><img />kH1w</h2>",
    by: "control",
  },
  {
    point: "heading, a line after a break",
    stored: "<h2>H0w<br>H1w</h2>",
    place: "click in H1w@0",
    command: "Link",
    write: "<h2>H0w<br /><a>H1w</a></h2>",
    caret: "text:H1w@0",
    typed: "<h2>H0w<br />k<a>H1w</a></h2>",
    by: "control",
  },
  {
    point: "item, a line after a break",
    stored: "<ul><li>T0w<br>T1w</li></ul>",
    place: "click in T1w@0",
    command: "Divider",
    write: "<ul><li>T0w<br /></li></ul><hr /><ul><li>T1w</li></ul>",
    caret: "text:T1w@0",
    typed: "<ul><li>T0w<br /></li></ul><hr /><ul><li>kT1w</li></ul>",
    by: "control",
  },
  {
    point: "item, a line after a break",
    stored: "<ul><li>T0w<br>T1w</li></ul>",
    place: "click in T1w@0",
    command: "Image",
    write: "<ul><li>T0w<br /><img />T1w</li></ul>",
    caret: "text:T1w@0",
    typed: "<ul><li>T0w<br /><img />kT1w</li></ul>",
    by: "control",
  },
  {
    point: "item, a line after a break",
    stored: "<ul><li>T0w<br>T1w</li></ul>",
    place: "click in T1w@0",
    command: "Link",
    write: "<ul><li>T0w<br /><a>T1w</a></li></ul>",
    caret: "text:T1w@0",
    typed: "<ul><li>T0w<br />k<a>T1w</a></li></ul>",
    by: "control",
  },
  {
    point: "item, an image after a break",
    stored:
      '<ul><li>T0w<br><img src="https://cdn.example.org/x.png" alt="" width="2" height="3" />T2w</li></ul>',
    place: "click in T2w@0",
    command: "Divider",
    write: "<ul><li>T0w<br /><img /></li></ul><hr /><ul><li>T2w</li></ul>",
    caret: "text:T2w@0",
    typed: "<ul><li>T0w<br /><img /></li></ul><hr /><ul><li>kT2w</li></ul>",
    by: "control",
  },
  {
    point: "item, an image after a break",
    stored:
      '<ul><li>T0w<br><img src="https://cdn.example.org/x.png" alt="" width="2" height="3" />T2w</li></ul>',
    place: "click in T2w@0",
    command: "Image",
    write: "<ul><li>T0w<br /><img /><img />T2w</li></ul>",
    caret: "text:T2w@0",
    typed: "<ul><li>T0w<br /><img /><img />kT2w</li></ul>",
    by: "control",
  },
  {
    point: "item, an image after a break",
    stored:
      '<ul><li>T0w<br><img src="https://cdn.example.org/x.png" alt="" width="2" height="3" />T2w</li></ul>',
    place: "click in T2w@0",
    command: "Link",
    write: "<ul><li>T0w<br /><img /><a>T2w</a></li></ul>",
    caret: "text:T2w@0",
    typed: "<ul><li>T0w<br /><img />k<a>T2w</a></li></ul>",
    by: "control",
  },
  {
    point: "lined item, a line after a break",
    stored: "<ul><li>Pw</li><li>T0w<br>T1w<hr></li><li>Nw</li></ul>",
    place: "click in T1w@0",
    command: "Divider",
    write:
      "<ul><li>Pw</li><li>T0w<br /></li></ul><hr /><ul><li>T1w<hr /></li><li>Nw</li></ul>",
    caret: "text:T1w@0",
    typed:
      "<ul><li>Pw</li><li>T0w<br /></li></ul><hr /><ul><li>kT1w<hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "lined item, a line after a break",
    stored: "<ul><li>Pw</li><li>T0w<br>T1w<hr></li><li>Nw</li></ul>",
    place: "click in T1w@0",
    command: "Image",
    write: "<ul><li>Pw</li><li>T0w<br /><img />T1w<hr /></li><li>Nw</li></ul>",
    caret: "text:T1w@0",
    typed: "<ul><li>Pw</li><li>T0w<br /><img />kT1w<hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "lined item, a line after a break",
    stored: "<ul><li>Pw</li><li>T0w<br>T1w<hr></li><li>Nw</li></ul>",
    place: "click in T1w@0",
    command: "Link",
    write: "<ul><li>Pw</li><li>T0w<br /><a>T1w</a><hr /></li><li>Nw</li></ul>",
    caret: "text:T1w@0",
    typed: "<ul><li>Pw</li><li>T0w<br />k<a>T1w</a><hr /></li><li>Nw</li></ul>",
    by: "control",
  },
  {
    point: "paragraph, a line after a break",
    stored: "<p>T0w<br>T1w</p>",
    place: "click in T0w@3, ArrowRight",
    command: "Divider",
    write: "<p>T0w<br /></p><hr /><p>T1w</p>",
    caret: "text:T1w@0",
    typed: "<p>T0w<br /></p><hr /><p>kT1w</p>",
    by: "control",
  },
  {
    point: "paragraph, a line after a break",
    stored: "<p>T0w<br>T1w</p>",
    place: "click in T0w@3, ArrowRight",
    command: "Image",
    write: "<p>T0w<br /><img />T1w</p>",
    caret: "text:T1w@0",
    typed: "<p>T0w<br /><img />kT1w</p>",
    by: "control",
  },
  {
    point: "paragraph, a line after a break",
    stored: "<p>T0w<br>T1w</p>",
    place: "click in T0w@3, ArrowRight",
    command: "Link",
    write: "<p>T0w<br /><a>T1w</a></p>",
    caret: "text:T1w@0",
    typed: "<p>T0w<br />k<a>T1w</a></p>",
    by: "control",
  },
  {
    point: "paragraph, a line after a break",
    stored: "<p>T0w<br>T1w</p>",
    place: "click in T1w@0",
    command: "Divider",
    write: "<p>T0w<br /></p><hr /><p>T1w</p>",
    caret: "text:T1w@0",
    typed: "<p>T0w<br /></p><hr /><p>kT1w</p>",
    by: "control",
  },
  {
    point: "paragraph, a line after a break",
    stored: "<p>T0w<br>T1w</p>",
    place: "click in T1w@0",
    command: "Image",
    write: "<p>T0w<br /><img />T1w</p>",
    caret: "text:T1w@0",
    typed: "<p>T0w<br /><img />kT1w</p>",
    by: "control",
  },
  {
    point: "paragraph, a line after a break",
    stored: "<p>T0w<br>T1w</p>",
    place: "click in T1w@0",
    command: "Link",
    write: "<p>T0w<br /><a>T1w</a></p>",
    caret: "text:T1w@0",
    typed: "<p>T0w<br />k<a>T1w</a></p>",
    by: "control",
  },
  {
    point: "paragraph, a line after a break",
    stored: "<p>T0w<br>T1w</p>",
    place: "click in T1w@1, ArrowLeft",
    command: "Divider",
    write: "<p>T0w<br /></p><hr /><p>T1w</p>",
    caret: "text:T1w@0",
    typed: "<p>T0w<br /></p><hr /><p>kT1w</p>",
    by: "control",
  },
  {
    point: "paragraph, a line after a break",
    stored: "<p>T0w<br>T1w</p>",
    place: "click in T1w@1, ArrowLeft",
    command: "Image",
    write: "<p>T0w<br /><img />T1w</p>",
    caret: "text:T1w@0",
    typed: "<p>T0w<br /><img />kT1w</p>",
    by: "control",
  },
  {
    point: "paragraph, a line after a break",
    stored: "<p>T0w<br>T1w</p>",
    place: "click in T1w@1, ArrowLeft",
    command: "Link",
    write: "<p>T0w<br /><a>T1w</a></p>",
    caret: "text:T1w@0",
    typed: "<p>T0w<br />k<a>T1w</a></p>",
    by: "control",
  },
  {
    point: "paragraph, an image after a break",
    stored:
      '<p>T0w<br><img src="https://cdn.example.org/x.png" alt="" width="2" height="3" />T2w</p>',
    place: "click in T0w@3, ArrowRight",
    command: "Divider",
    write: "<p>T0w<br /></p><hr /><p><img />T2w</p>",
    caret: "element:paragraph@0",
    typed: "<p>T0w<br /></p><hr /><p>k<img />T2w</p>",
    by: "control",
  },
  {
    point: "paragraph, an image after a break",
    stored:
      '<p>T0w<br><img src="https://cdn.example.org/x.png" alt="" width="2" height="3" />T2w</p>',
    place: "click in T0w@3, ArrowRight",
    command: "Image",
    write: "<p>T0w<br /><img /><img />T2w</p>",
    caret: "element:paragraph@3",
    typed: "<p>T0w<br /><img />k<img />T2w</p>",
    by: "control",
  },
  {
    point: "paragraph, an image after a break",
    stored:
      '<p>T0w<br><img src="https://cdn.example.org/x.png" alt="" width="2" height="3" />T2w</p>',
    place: "click in T2w@0",
    command: "Divider",
    write: "<p>T0w<br /><img /></p><hr /><p>T2w</p>",
    caret: "text:T2w@0",
    typed: "<p>T0w<br /><img /></p><hr /><p>kT2w</p>",
    by: "control",
  },
  {
    point: "paragraph, an image after a break",
    stored:
      '<p>T0w<br><img src="https://cdn.example.org/x.png" alt="" width="2" height="3" />T2w</p>',
    place: "click in T2w@0",
    command: "Image",
    write: "<p>T0w<br /><img /><img />T2w</p>",
    caret: "text:T2w@0",
    typed: "<p>T0w<br /><img /><img />kT2w</p>",
    by: "control",
  },
  {
    point: "paragraph, an image after a break",
    stored:
      '<p>T0w<br><img src="https://cdn.example.org/x.png" alt="" width="2" height="3" />T2w</p>',
    place: "click in T2w@0",
    command: "Link",
    write: "<p>T0w<br /><img /><a>T2w</a></p>",
    caret: "text:T2w@0",
    typed: "<p>T0w<br /><img />k<a>T2w</a></p>",
    by: "control",
  },
  {
    point: "paragraph, two breaks",
    stored: "<p>T0w<br><br>T2w</p>",
    place: "click in T2w@0, ArrowLeft",
    command: "Divider",
    write: "<p>T0w<br /></p><hr /><p><br />T2w</p>",
    caret: "element:paragraph@0",
    typed: "<p>T0w<br /></p><hr /><p>k<br />T2w</p>",
    by: "control",
  },
  {
    point: "paragraph, two breaks",
    stored: "<p>T0w<br><br>T2w</p>",
    place: "click in T2w@0, ArrowLeft",
    command: "Image",
    write: "<p>T0w<br /><img /><br />T2w</p>",
    caret: "element:paragraph@3",
    typed: "<p>T0w<br /><img />k<br />T2w</p>",
    by: "control",
  },
  {
    point: "quote, a line after a break",
    stored: "<blockquote><p>T0w<br>T1w</p></blockquote>",
    place: "click in T1w@0",
    command: "Divider",
    write:
      "<blockquote><p>T0w<br /></p></blockquote><hr /><blockquote><p>T1w</p></blockquote>",
    caret: "text:T1w@0",
    typed:
      "<blockquote><p>T0w<br /></p></blockquote><hr /><blockquote><p>kT1w</p></blockquote>",
    by: "control",
  },
  {
    point: "quote, a line after a break",
    stored: "<blockquote><p>T0w<br>T1w</p></blockquote>",
    place: "click in T1w@0",
    command: "Image",
    write: "<blockquote><p>T0w<br /><img />T1w</p></blockquote>",
    caret: "text:T1w@0",
    typed: "<blockquote><p>T0w<br /><img />kT1w</p></blockquote>",
    by: "control",
  },
  {
    point: "quote, a line after a break",
    stored: "<blockquote><p>T0w<br>T1w</p></blockquote>",
    place: "click in T1w@0",
    command: "Link",
    write: "<blockquote><p>T0w<br /><a>T1w</a></p></blockquote>",
    caret: "text:T1w@0",
    typed: "<blockquote><p>T0w<br />k<a>T1w</a></p></blockquote>",
    by: "control",
  },
];
