// R2, Task 10: the cells of `rich-text-decorator-paste.test.tsx`. Literals
// from Task 2's fixture at `<base>` (`rich-text-decorator-base-2.json`, R2's
// plans branch: the paste at the twin caret, then the rule removed), from
// Task 10's own measurement at `<base>` where the fixture has none (the
// same twin pastes beside quotes, links, images, ordered lists and an empty
// paragraph, in a quote, with several rules selected; the image and figure
// pastes; the pastes at a caret with no text place), and from U1 and U9
// where they decide the write.

/** The field's stored image and figure, as the kit mounts them. */
export const IMG =
  '<img src="https://cdn.example.org/x.png" alt="" width="2" height="3" />';
export const FIG =
  '<figure><img src="https://cdn.example.org/f.png" alt="F" width="2" height="3" /><figcaption>Fc</figcaption></figure>';
const FIG_SHORT = "<figure><img /><figcaption>Fc</figcaption></figure>";

export type PasteName =
  | "plain one line"
  | "plain three lines"
  | "HTML one paragraph"
  | "files only"
  | "empty";

/** How the node is selected, or the caret placed. */
export type Select =
  /** A held press on each rule by index, Shift held from the second on. */
  | { press: number[] }
  /** A click in `word` (at `offset`, its end when left out), then `key` until a node is selected. */
  | { arrow: [word: string, offset: number | undefined, key: string] }
  /** A route to a collapsed caret with no text place (Task 5's routes). */
  | { route: "focus" | "press then Backspace"; rule?: number };

export type PasteCell = {
  name: string;
  stored: string;
  select: Select;
  /** The selection the place leaves. */
  placed: string;
  paste: PasteName;
  write: string | null;
  caret: string;
  /** "control" where `<base>` writes it; otherwise the requirement. */
  by: string;
  /** The place made an edit of its own (a press, then Backspace). */
  placeWrites?: boolean;
  /**
   * False where the value checked is the empty value the place handed out
   * (P4 of Task 2), which is not a stored value.
   */
  fixedPoint?: boolean;
};

const RULE = "node:horizontalrule";
const RULES = "node:horizontalrule,horizontalrule";

const cell = (
  name: string,
  stored: string,
  select: Select,
  placed: string,
  by: string,
  writes: Partial<Record<PasteName, [string | null, string]>>
): PasteCell[] =>
  Object.entries(writes).map(([paste, [write, caret]]) => ({
    name,
    stored,
    select,
    placed,
    paste: paste as PasteName,
    write,
    caret,
    by,
  }));

const press = (...rules: number[]): Select => ({ press: rules });

/**
 * C15 in ordinary content (T37.1): with a rule selected, a plain-text paste
 * writes what the same paste writes at the point directly after the rule
 * with the rule then taken out. `<base>` writes nothing.
 */
export const C15_CELLS: PasteCell[] = [
  ...cell("root", "<p>T0w</p><hr><p>T2w</p>", press(0), RULE, "C15, T37.1", {
    "plain one line": ["<p>T0w</p><p>AqT2w</p>", "text:AqT2w@2"],
    "plain three lines": [
      "<p>T0w</p><p>Aq</p><p>Bq</p><p>CqT2w</p>",
      "text:CqT2w@2",
    ],
  }),
  ...cell("root, rule first", "<hr><p>T1w</p>", press(0), RULE, "C15, T37.1", {
    "plain one line": ["<p>AqT1w</p>", "text:AqT1w@2"],
    "plain three lines": ["<p>Aq</p><p>Bq</p><p>CqT1w</p>", "text:CqT1w@2"],
  }),
  ...cell(
    "root, two rules, the second",
    "<p>T0w</p><hr><hr><p>T3w</p>",
    press(1),
    RULE,
    "C15, T37.1 (only the selected rule goes)",
    {
      "plain one line": ["<p>T0w</p><hr /><p>AqT3w</p>", "text:AqT3w@2"],
      "plain three lines": [
        "<p>T0w</p><hr /><p>Aq</p><p>Bq</p><p>CqT3w</p>",
        "text:CqT3w@2",
      ],
    }
  ),
  ...cell(
    "beside lists",
    "<ul><li>Pw</li></ul><hr><ul><li>Nw</li></ul>",
    press(0),
    RULE,
    "C15, T37.1, U7 (the two lists join)",
    {
      "plain one line": ["<ul><li>Pw</li><li>AqNw</li></ul>", "text:AqNw@2"],
      "plain three lines": [
        "<ul><li>Pw</li><li>Aq</li><li>Bq</li><li>CqNw</li></ul>",
        "text:CqNw@2",
      ],
    }
  ),
  ...cell(
    "beside ordered lists",
    "<ol><li>Pw</li></ol><hr><ol><li>Nw</li></ol>",
    press(0),
    RULE,
    "C15, T37.1, U7 (the two lists join)",
    {
      "plain one line": ["<ol><li>Pw</li><li>AqNw</li></ol>", "text:AqNw@2"],
      "plain three lines": [
        "<ol><li>Pw</li><li>Aq</li><li>Bq</li><li>CqNw</li></ol>",
        "text:CqNw@2",
      ],
    }
  ),
  ...cell(
    "beside headings",
    "<h3>H0w</h3><hr><h3>H2w</h3>",
    press(0),
    RULE,
    "C15, T37.1",
    {
      "plain one line": ["<h3>H0w</h3><h3>AqH2w</h3>", "text:AqH2w@2"],
      "plain three lines": [
        "<h3>H0w</h3><h3>Aq</h3><h3>Bq</h3><h3>CqH2w</h3>",
        "text:CqH2w@2",
      ],
    }
  ),
  ...cell(
    "beside code",
    "<pre><code>C0w</code></pre><hr><pre><code>C2w</code></pre>",
    press(0),
    RULE,
    "C15, T37.1",
    {
      "plain one line": [
        "<pre><code>C0w</code></pre><pre><code>AqC2w</code></pre>",
        "text:AqC2w@2",
      ],
      "plain three lines": [
        "<pre><code>C0w</code></pre><pre><code>Aq\nBq\nCqC2w</code></pre>",
        "text:CqC2w@2",
      ],
    }
  ),
  ...cell(
    "beside quotes",
    "<blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote>",
    press(0),
    RULE,
    "C15, T37.1",
    {
      "plain one line": [
        "<blockquote><p>Q0w</p></blockquote><blockquote><p>AqQ2w</p></blockquote>",
        "text:AqQ2w@2",
      ],
      "plain three lines": [
        "<blockquote><p>Q0w</p></blockquote><blockquote><p>Aq</p><p>Bq</p><p>CqQ2w</p></blockquote>",
        "text:CqQ2w@2",
      ],
    }
  ),
  ...cell(
    "root, before a quote",
    "<p>T0w</p><hr><blockquote><p>Q2w</p></blockquote>",
    press(0),
    RULE,
    "C15, T37.1",
    {
      "plain one line": [
        "<p>T0w</p><blockquote><p>AqQ2w</p></blockquote>",
        "text:AqQ2w@2",
      ],
      "plain three lines": [
        "<p>T0w</p><blockquote><p>Aq</p><p>Bq</p><p>CqQ2w</p></blockquote>",
        "text:CqQ2w@2",
      ],
    }
  ),
  ...cell(
    "root, before a link",
    '<p>T0w</p><hr><p><a href="https://example.org/">Lw</a> T2w</p>',
    press(0),
    RULE,
    "C15, T37.1",
    {
      "plain one line": ["<p>T0w</p><p>Aq<a>Lw</a> T2w</p>", "text:Aq@2"],
      "plain three lines": [
        "<p>T0w</p><p>Aq</p><p>Bq</p><p>Cq<a>Lw</a> T2w</p>",
        "text:Cq@2",
      ],
    }
  ),
  ...cell(
    "root, before an image",
    `<p>T0w</p><hr><p>${IMG}T2w</p>`,
    press(0),
    RULE,
    "C15, T37.1",
    {
      "plain one line": ["<p>T0w</p><p>Aq<img />T2w</p>", "text:Aq@2"],
      "plain three lines": [
        "<p>T0w</p><p>Aq</p><p>Bq</p><p>Cq<img />T2w</p>",
        "text:Cq@2",
      ],
    }
  ),
  ...cell(
    "root, before an empty paragraph",
    "<p>T0w</p><hr><p></p>",
    press(0),
    RULE,
    "C15, T37.1",
    {
      "plain one line": ["<p>T0w</p><p>Aq</p>", "text:Aq@2"],
      "plain three lines": [
        "<p>T0w</p><p>Aq</p><p>Bq</p><p>Cq</p>",
        "text:Cq@2",
      ],
    }
  ),
  ...cell(
    "quote between paragraphs",
    "<blockquote><p>Q0w</p><hr><p>Q2w</p></blockquote>",
    press(0),
    RULE,
    "C15, T37.1",
    {
      "plain one line": [
        "<blockquote><p>Q0w</p><p>AqQ2w</p></blockquote>",
        "text:AqQ2w@2",
      ],
      "plain three lines": [
        "<blockquote><p>Q0w</p><p>Aq</p><p>Bq</p><p>CqQ2w</p></blockquote>",
        "text:CqQ2w@2",
      ],
    }
  ),
  ...cell(
    "quote, rule first",
    "<blockquote><hr><p>Q1w</p></blockquote>",
    press(0),
    RULE,
    "C15, T37.1",
    {
      "plain one line": [
        "<blockquote><p>AqQ1w</p></blockquote>",
        "text:AqQ1w@2",
      ],
      "plain three lines": [
        "<blockquote><p>Aq</p><p>Bq</p><p>CqQ1w</p></blockquote>",
        "text:CqQ1w@2",
      ],
    }
  ),
  ...cell(
    "quote, two rules, the second",
    "<blockquote><p>Q0w</p><hr><hr><p>Q3w</p></blockquote>",
    press(1),
    RULE,
    "C15, T37.1 (only the selected rule goes)",
    {
      "plain one line": [
        "<blockquote><p>Q0w</p><hr /><p>AqQ3w</p></blockquote>",
        "text:AqQ3w@2",
      ],
      "plain three lines": [
        "<blockquote><p>Q0w</p><hr /><p>Aq</p><p>Bq</p><p>CqQ3w</p></blockquote>",
        "text:CqQ3w@2",
      ],
    }
  ),
];

/**
 * U2: several rules selected (a press, then a Shift+press): the paste acts
 * directly after the last selected rule in document order, and every
 * selected rule goes (T37.1). In ordinary content `<base>` writes nothing;
 * in a lined item it acts after the rule pressed last.
 */
export const SEVERAL_CELLS: PasteCell[] = [
  ...cell(
    "two root rules, the first pressed first",
    "<p>T0w</p><hr><hr><p>T3w</p>",
    press(0, 1),
    RULES,
    "U2, C15, T37.1",
    {
      "plain one line": ["<p>T0w</p><p>AqT3w</p>", "text:AqT3w@2"],
      "plain three lines": [
        "<p>T0w</p><p>Aq</p><p>Bq</p><p>CqT3w</p>",
        "text:CqT3w@2",
      ],
    }
  ),
  ...cell(
    "two root rules, the second pressed first",
    "<p>T0w</p><hr><hr><p>T3w</p>",
    press(1, 0),
    RULES,
    "U2, C15, T37.1",
    {
      "plain one line": ["<p>T0w</p><p>AqT3w</p>", "text:AqT3w@2"],
      "plain three lines": [
        "<p>T0w</p><p>Aq</p><p>Bq</p><p>CqT3w</p>",
        "text:CqT3w@2",
      ],
    }
  ),
  ...cell(
    "two root rules with a paragraph between",
    "<p>T0w</p><hr><p>T2w</p><hr><p>T4w</p>",
    press(0, 1),
    RULES,
    "U2, C15, T37.1",
    {
      "plain one line": ["<p>T0w</p><p>T2w</p><p>AqT4w</p>", "text:AqT4w@2"],
    }
  ),
  ...cell(
    "two rules in a lined item, the first pressed first",
    "<ul><li>Pw</li><li>T0w<hr>T2w<hr>T4w</li><li>Nw</li></ul>",
    press(0, 1),
    RULES,
    "control",
    {
      "plain one line": [
        "<ul><li>Pw</li><li>T0wT2wAqT4w</li><li>Nw</li></ul>",
        "text:T0wT2wAqT4w@8",
      ],
    }
  ),
  ...cell(
    "two rules in a lined item, the second pressed first",
    "<ul><li>Pw</li><li>T0w<hr>T2w<hr>T4w</li><li>Nw</li></ul>",
    press(1, 0),
    RULES,
    "U2, T37.1",
    {
      "plain one line": [
        "<ul><li>Pw</li><li>T0wT2wAqT4w</li><li>Nw</li></ul>",
        "text:T0wT2wAqT4w@8",
      ],
    }
  ),
  ...cell(
    "two rules after a quote in a lined item, the second pressed first",
    "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote><hr>T2w<hr>T4w</li><li>Nw</li></ul>",
    press(1, 0),
    RULES,
    "U2, T37.1",
    {
      "plain one line": [
        "<ul><li>Pw</li><li><blockquote><p>Q0w</p></blockquote>T2wAqT4w</li><li>Nw</li></ul>",
        "text:T2wAqT4w@5",
      ],
    }
  ),
];

/**
 * U1: a rule with nothing after it, or another rule or a figure directly
 * after it: the paste acts in a new paragraph made directly after the
 * (last) selected rule, and the rules stay. `<base>` writes nothing.
 */
export const NO_TEXT_PLACE_CELLS: PasteCell[] = [
  ...cell("root, rule last", "<p>T0w</p><hr>", press(0), RULE, "U1", {
    "plain one line": ["<p>T0w</p><hr /><p>Aq</p>", "text:Aq@2"],
    "plain three lines": [
      "<p>T0w</p><hr /><p>Aq</p><p>Bq</p><p>Cq</p>",
      "text:Cq@2",
    ],
  }),
  ...cell("root, one rule only", "<hr>", press(0), RULE, "U1", {
    "plain one line": ["<hr /><p>Aq</p>", "text:Aq@2"],
    "plain three lines": ["<hr /><p>Aq</p><p>Bq</p><p>Cq</p>", "text:Cq@2"],
  }),
  ...cell(
    "root, two rules, the first",
    "<p>T0w</p><hr><hr><p>T3w</p>",
    press(0),
    RULE,
    "U1",
    {
      "plain one line": [
        "<p>T0w</p><hr /><p>Aq</p><hr /><p>T3w</p>",
        "text:Aq@2",
      ],
      "plain three lines": [
        "<p>T0w</p><hr /><p>Aq</p><p>Bq</p><p>Cq</p><hr /><p>T3w</p>",
        "text:Cq@2",
      ],
    }
  ),
  ...cell(
    "root, two rules only, the second",
    "<hr><hr>",
    press(1),
    RULE,
    "U1",
    {
      "plain one line": ["<hr /><hr /><p>Aq</p>", "text:Aq@2"],
    }
  ),
  ...cell(
    "root, a figure after the rule",
    `<p>T0w</p><hr>${FIG}<p>T3w</p>`,
    press(0),
    RULE,
    "U1",
    {
      "plain one line": [
        `<p>T0w</p><hr /><p>Aq</p>${FIG_SHORT}<p>T3w</p>`,
        "text:Aq@2",
      ],
      "plain three lines": [
        `<p>T0w</p><hr /><p>Aq</p><p>Bq</p><p>Cq</p>${FIG_SHORT}<p>T3w</p>`,
        "text:Cq@2",
      ],
    }
  ),
  ...cell(
    "quote, rule last",
    "<blockquote><p>Q0w</p><hr></blockquote><p>T2w</p>",
    press(0),
    RULE,
    "U1",
    {
      "plain one line": [
        "<blockquote><p>Q0w</p><hr /><p>Aq</p></blockquote><p>T2w</p>",
        "text:Aq@2",
      ],
      "plain three lines": [
        "<blockquote><p>Q0w</p><hr /><p>Aq</p><p>Bq</p><p>Cq</p></blockquote><p>T2w</p>",
        "text:Cq@2",
      ],
    }
  ),
  ...cell(
    "quote, two rules, the first",
    "<blockquote><p>Q0w</p><hr><hr><p>Q3w</p></blockquote>",
    press(0),
    RULE,
    "U1",
    {
      "plain one line": [
        "<blockquote><p>Q0w</p><hr /><p>Aq</p><hr /><p>Q3w</p></blockquote>",
        "text:Aq@2",
      ],
    }
  ),
  ...cell(
    "two root rules last, both selected",
    "<p>T0w</p><hr><hr>",
    press(0, 1),
    RULES,
    "U1, U2",
    {
      "plain one line": ["<p>T0w</p><hr /><hr /><p>Aq</p>", "text:Aq@2"],
    }
  ),
];

/**
 * Controls: what `<base>` already writes. A paste that inserts nothing over
 * a rule changes nothing (D15); an HTML paste over a rule in ordinary
 * content is not C15's and keeps `<base>`'s write (Task 10 Step 2), at a
 * rule with no text place after it too (P-T10-1).
 */
export const RULE_CONTROL_CELLS: PasteCell[] = [
  ...cell("root", "<p>T0w</p><hr><p>T2w</p>", press(0), RULE, "control", {
    "HTML one paragraph": ["<p>T0w</p><p>Hq</p><p>T2w</p>", "text:Hq@2"],
    "files only": [null, RULE],
    empty: [null, RULE],
  }),
  ...cell("root, rule first", "<hr><p>T1w</p>", press(0), RULE, "control", {
    "HTML one paragraph": ["<p>Hq</p><p>T1w</p>", "text:Hq@2"],
  }),
  ...cell(
    "beside lists",
    "<ul><li>Pw</li></ul><hr><ul><li>Nw</li></ul>",
    press(0),
    RULE,
    "control",
    {
      "HTML one paragraph": [
        "<ul><li>Pw</li></ul><p>Hq</p><ul><li>Nw</li></ul>",
        "text:Hq@2",
      ],
    }
  ),
  ...cell(
    "beside headings",
    "<h3>H0w</h3><hr><h3>H2w</h3>",
    press(0),
    RULE,
    "control",
    {
      "HTML one paragraph": ["<h3>H0w</h3><p>Hq</p><h3>H2w</h3>", "text:Hq@2"],
    }
  ),
  ...cell(
    "beside code",
    "<pre><code>C0w</code></pre><hr><pre><code>C2w</code></pre>",
    press(0),
    RULE,
    "control",
    {
      "HTML one paragraph": [
        "<pre><code>C0w</code></pre><p>Hq</p><pre><code>C2w</code></pre>",
        "text:Hq@2",
      ],
    }
  ),
  ...cell(
    "two root rules, both selected",
    "<p>T0w</p><hr><hr><p>T3w</p>",
    press(0, 1),
    RULES,
    "control",
    {
      "HTML one paragraph": ["<p>T0w</p><p>Hq</p><p>T3w</p>", "text:Hq@2"],
      "files only": [null, RULES],
    }
  ),
  ...cell("root, rule last", "<p>T0w</p><hr>", press(0), RULE, "control", {
    "HTML one paragraph": ["<p>T0w</p><p>Hq</p>", "text:Hq@2"],
    "files only": [null, RULE],
    empty: [null, RULE],
  }),
  ...cell(
    "root, two rules, the first",
    "<p>T0w</p><hr><hr><p>T3w</p>",
    press(0),
    RULE,
    "control",
    {
      "HTML one paragraph": [
        "<p>T0w</p><p>Hq</p><hr /><p>T3w</p>",
        "text:Hq@2",
      ],
      empty: [null, RULE],
    }
  ),
  ...cell(
    "quote between paragraphs",
    "<blockquote><p>Q0w</p><hr><p>Q2w</p></blockquote>",
    press(0),
    RULE,
    "control",
    {
      "files only": [null, RULE],
      empty: [null, RULE],
    }
  ),
  ...cell(
    "quote, rule last",
    "<blockquote><p>Q0w</p><hr></blockquote><p>T2w</p>",
    press(0),
    RULE,
    "control",
    {
      "files only": [null, RULE],
    }
  ),
];

/**
 * U9: an HTML paste with a rule selected among a quote's paragraphs (the
 * page crashes at `<base>` in each of these cells) runs at the twin caret,
 * and the selected rule then goes (T37.1): the write the same HTML paste
 * writes there with the rule taken out. With no text place after the rule
 * there is no twin caret: the paste runs in U1's new paragraph and the rule
 * goes (P-T10-2).
 */
export const U9_CELLS: PasteCell[] = [
  ...cell(
    "quote between paragraphs",
    "<blockquote><p>Q0w</p><hr><p>Q2w</p></blockquote>",
    press(0),
    RULE,
    "U9, T37.1",
    {
      "HTML one paragraph": [
        "<blockquote><p>Q0w</p><p>HqQ2w</p></blockquote>",
        "text:HqQ2w@2",
      ],
    }
  ),
  ...cell(
    "quote, rule first",
    "<blockquote><hr><p>Q1w</p></blockquote>",
    press(0),
    RULE,
    "U9, T37.1",
    {
      "HTML one paragraph": [
        "<blockquote><p>HqQ1w</p></blockquote>",
        "text:HqQ1w@2",
      ],
    }
  ),
  ...cell(
    "quote, two rules, the second",
    "<blockquote><p>Q0w</p><hr><hr><p>Q3w</p></blockquote>",
    press(1),
    RULE,
    "U9, T37.1",
    {
      "HTML one paragraph": [
        "<blockquote><p>Q0w</p><hr /><p>HqQ3w</p></blockquote>",
        "text:HqQ3w@2",
      ],
    }
  ),
  ...cell(
    "quote, rule last",
    "<blockquote><p>Q0w</p><hr></blockquote><p>T2w</p>",
    press(0),
    RULE,
    "U9, U1 (P-T10-2)",
    {
      "HTML one paragraph": [
        "<blockquote><p>Q0w</p><p>Hq</p></blockquote><p>T2w</p>",
        "text:Hq@2",
      ],
    }
  ),
  ...cell(
    "quote, two rules, the first",
    "<blockquote><p>Q0w</p><hr><hr><p>Q3w</p></blockquote>",
    press(0),
    RULE,
    "U9, U1 (P-T10-2)",
    {
      "HTML one paragraph": [
        "<blockquote><p>Q0w</p><p>Hq</p><hr /><p>Q3w</p></blockquote>",
        "text:Hq@2",
      ],
    }
  ),
];

const arrow = (
  word: string,
  offset: number | undefined,
  key: string
): Select => ({
  arrow: [word, offset, key],
});

/** The image and figure selections an arrow reaches, with what follows. */
const IMAGE = "node:cms-image";
const FIGURE = "node:cms-figure";

/**
 * D15: with an image selected a paste works as typing does, by the field's
 * existing rule: the content lands beside the image and the image stays.
 * `<base>` meets it: controls.
 */
export const IMAGE_CELLS: PasteCell[] = [
  ...cell(
    "image in a root paragraph, ArrowRight",
    `<p>T0w${IMG}T2w</p>`,
    arrow("T0w", undefined, "ArrowRight"),
    IMAGE,
    "control",
    {
      "plain one line": ["<p>T0w<img />AqT2w</p>", "text:AqT2w@2"],
      "plain three lines": [
        "<p>T0w<img />Aq</p><p>Bq</p><p>CqT2w</p>",
        "text:CqT2w@2",
      ],
      "HTML one paragraph": ["<p>T0w<img />HqT2w</p>", "text:HqT2w@2"],
      "files only": [null, "text:T2w@0"],
      empty: [null, "text:T2w@0"],
    }
  ),
  ...cell(
    "image in a root paragraph, ArrowLeft",
    `<p>T0w${IMG}T2w</p>`,
    arrow("T2w", 0, "ArrowLeft"),
    IMAGE,
    "control",
    {
      "plain one line": ["<p>T0wAq<img />T2w</p>", "text:T0wAq@5"],
      "plain three lines": [
        "<p>T0wAq</p><p>Bq</p><p>Cq<img />T2w</p>",
        "text:Cq@2",
      ],
      "HTML one paragraph": ["<p>T0wHq<img />T2w</p>", "text:T0wHq@5"],
      "files only": [null, "text:T0w@3"],
    }
  ),
  ...cell(
    "image last in a root paragraph, ArrowRight",
    `<p>T0w${IMG}</p><p>T1w</p>`,
    arrow("T0w", undefined, "ArrowRight"),
    IMAGE,
    "control",
    {
      "plain one line": ["<p>T0w<img />Aq</p><p>T1w</p>", "text:Aq@2"],
      "HTML one paragraph": ["<p>T0w<img />Hq</p><p>T1w</p>", "text:Hq@2"],
      "files only": [null, "element:paragraph@2"],
    }
  ),
  ...cell(
    "image first in a root paragraph, ArrowLeft",
    `<p>${IMG}T1w</p>`,
    arrow("T1w", 0, "ArrowLeft"),
    IMAGE,
    "control",
    {
      "plain one line": ["<p>Aq<img />T1w</p>", "text:Aq@2"],
      "files only": [null, "element:paragraph@0"],
    }
  ),
  ...cell(
    "image in an item, ArrowRight",
    `<ul><li>T0w${IMG}T2w</li></ul>`,
    arrow("T0w", undefined, "ArrowRight"),
    IMAGE,
    "control",
    {
      "plain one line": ["<ul><li>T0w<img />AqT2w</li></ul>", "text:AqT2w@2"],
      "plain three lines": [
        "<ul><li>T0w<img />Aq</li><li>Bq</li><li>CqT2w</li></ul>",
        "text:CqT2w@2",
      ],
    }
  ),
  ...cell(
    "image in a quote, ArrowLeft",
    `<blockquote><p>T0w${IMG}T2w</p></blockquote>`,
    arrow("T2w", 0, "ArrowLeft"),
    IMAGE,
    "control",
    {
      "plain one line": [
        "<blockquote><p>T0wAq<img />T2w</p></blockquote>",
        "text:T0wAq@5",
      ],
    }
  ),
  ...cell(
    "image in a heading, ArrowRight",
    `<h3>H0w${IMG}H2w</h3>`,
    arrow("H0w", undefined, "ArrowRight"),
    IMAGE,
    "control",
    {
      "plain one line": ["<h3>H0w<img />AqH2w</h3>", "text:AqH2w@2"],
      "HTML one paragraph": ["<p>H0w<img /></p><h3>HqH2w</h3>", "text:HqH2w@2"],
    }
  ),
  ...cell(
    "image in a lined item, ArrowRight",
    `<ul><li>Pw</li><li>T0w${IMG}T2w<hr></li><li>Nw</li></ul>`,
    arrow("T0w", undefined, "ArrowRight"),
    IMAGE,
    "control",
    {
      "plain one line": [
        "<ul><li>Pw</li><li>T0w<img />AqT2w<hr /></li><li>Nw</li></ul>",
        "text:AqT2w@2",
      ],
      "files only": [null, "text:T2w@0"],
    }
  ),
];

/**
 * A figure selected: the content lands beside it and it stays (controls;
 * with nothing after it, in a new paragraph after it, as U1 rules). A paste
 * that inserts nothing changes nothing and makes no undo step (D15, U1):
 * `<base>` makes an empty paragraph beside a figure with no block on that
 * side.
 */
export const FIGURE_CELLS: PasteCell[] = [
  ...cell(
    "figure in root, ArrowRight",
    `<p>T0w</p>${FIG}<p>T2w</p>`,
    arrow("T0w", undefined, "ArrowRight"),
    FIGURE,
    "control",
    {
      "plain one line": [`<p>T0w</p>${FIG_SHORT}<p>AqT2w</p>`, "text:AqT2w@2"],
      "HTML one paragraph": [
        `<p>T0w</p>${FIG_SHORT}<p>HqT2w</p>`,
        "text:HqT2w@2",
      ],
      "files only": [null, "text:T2w@0"],
    }
  ),
  ...cell(
    "figure in root, ArrowLeft",
    `<p>T0w</p>${FIG}<p>T2w</p>`,
    arrow("T2w", 0, "ArrowLeft"),
    FIGURE,
    "control",
    {
      "plain one line": [`<p>T0wAq</p>${FIG_SHORT}<p>T2w</p>`, "text:T0wAq@5"],
      empty: [null, "text:T0w@3"],
    }
  ),
  ...cell(
    "figure last, ArrowRight",
    `<p>T0w</p>${FIG}`,
    arrow("T0w", undefined, "ArrowRight"),
    FIGURE,
    "control",
    {
      "plain one line": [`<p>T0w</p>${FIG_SHORT}<p>Aq</p>`, "text:Aq@2"],
      "plain three lines": [
        `<p>T0w</p>${FIG_SHORT}<p>Aq</p><p>Bq</p><p>Cq</p>`,
        "text:Cq@2",
      ],
      "HTML one paragraph": [`<p>T0w</p>${FIG_SHORT}<p>Hq</p>`, "text:Hq@2"],
    }
  ),
  ...cell(
    "figure with a rule after, ArrowRight",
    `<p>T0w</p>${FIG}<hr><p>T3w</p>`,
    arrow("T0w", undefined, "ArrowRight"),
    FIGURE,
    "control",
    {
      "plain one line": [
        `<p>T0w</p>${FIG_SHORT}<p>Aq</p><hr /><p>T3w</p>`,
        "text:Aq@2",
      ],
    }
  ),
  ...cell(
    "figure last, ArrowRight",
    `<p>T0w</p>${FIG}`,
    arrow("T0w", undefined, "ArrowRight"),
    FIGURE,
    "D15, U1",
    {
      "files only": [null, FIGURE],
      empty: [null, FIGURE],
    }
  ),
  ...cell(
    "figure with a rule after, ArrowRight",
    `<p>T0w</p>${FIG}<hr><p>T3w</p>`,
    arrow("T0w", undefined, "ArrowRight"),
    FIGURE,
    "D15, U1",
    {
      "files only": [null, FIGURE],
      empty: [null, FIGURE],
    }
  ),
  ...cell(
    "figure first, ArrowLeft",
    `${FIG}<p>T1w</p>`,
    arrow("T1w", 0, "ArrowLeft"),
    FIGURE,
    "D15",
    {
      "files only": [null, FIGURE],
      empty: [null, FIGURE],
    }
  ),
];

/**
 * U1: a collapsed caret with no text place (Task 5's routes): a paste acts
 * in a new paragraph made there; a paste that inserts nothing makes none.
 * `<base>` meets it: controls, except the plain one-line paste at the end of
 * content that ends with a rule (its undo does not restore the state before).
 */
export const CARET_CELLS: PasteCell[] = [
  ...cell(
    "editor.focus() on content that ends with a rule",
    "<p>T0w</p><hr>",
    { route: "focus" },
    "element:root@2",
    "control",
    {
      "plain one line": ["<p>T0w</p><hr /><p>Aq</p>", "text:Aq@2"],
      "plain three lines": [
        "<p>T0w</p><hr /><p>Aq</p><p>Bq</p><p>Cq</p>",
        "text:Cq@2",
      ],
      "HTML one paragraph": ["<p>T0w</p><hr /><p>Hq</p>", "text:Hq@2"],
      "files only": [null, "element:root@2"],
      empty: [null, "element:root@2"],
    }
  ),
  ...cell(
    "editor.focus() on content that is one rule",
    "<hr>",
    { route: "focus" },
    "element:root@1",
    "control",
    {
      "plain one line": ["<hr /><p>Aq</p>", "text:Aq@2"],
      "HTML one paragraph": ["<hr /><p>Hq</p>", "text:Hq@2"],
      empty: [null, "element:root@1"],
    }
  ),
  ...cell(
    "Backspace on a selected rule between two rules",
    "<p>T0w</p><hr><hr><hr><p>T4w</p>",
    { route: "press then Backspace", rule: 1 },
    "element:root@2",
    "control",
    {
      "plain one line": [
        "<p>T0w</p><hr /><p>Aq</p><hr /><p>T4w</p>",
        "text:Aq@2",
      ],
      "plain three lines": [
        "<p>T0w</p><hr /><p>Aq</p><p>Bq</p><p>Cq</p><hr /><p>T4w</p>",
        "text:Cq@2",
      ],
      "HTML one paragraph": [
        "<p>T0w</p><hr /><p>Hq</p><hr /><p>T4w</p>",
        "text:Hq@2",
      ],
      "files only": [null, "element:root@2"],
    }
  ),
  ...cell(
    "Backspace on a selected rule that is the only child",
    "<hr>",
    { route: "press then Backspace", rule: 0 },
    "element:root@0",
    "control",
    {
      "plain one line": ["<p>Aq</p>", "text:Aq@2"],
      "HTML one paragraph": ["<p>Hq</p>", "text:Hq@2"],
      empty: [null, "element:root@0"],
    }
  ),
]
  .map((entry) =>
    // `<base>`'s undo of this one paste does not restore the state before: U1's
    // single undo step is R2's, so it is not a control
    entry.name === "editor.focus() on content that ends with a rule" &&
    entry.paste === "plain one line"
      ? { ...entry, by: "U1" }
      : entry
  )
  .map((entry) =>
    "route" in entry.select && entry.select.route === "press then Backspace"
      ? {
          ...entry,
          placeWrites: true,
          fixedPoint:
            entry.stored === "<hr>" && entry.write === null ? false : undefined,
        }
      : entry
  );
