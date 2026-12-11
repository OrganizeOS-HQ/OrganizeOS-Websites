// R2, Task 11: the cells of the `rich-text-decorator-arrows*` tests (K8,
// 16.17, check 3, D15, T81.4, U1, U2). Each expected caret or write is the
// one the requirement names; a cell `<base>` already meets is a control,
// read against Task 2's fixture at `<base>` (`rich-text-decorator-base-3.json`,
// R2's plans branch) and Task 11's own measurement at `<base>`.

/** The words of a container's two sides, and their directions. */
export type Sides = {
  dir: "ltr" | "rtl" | "ltr then rtl" | "rtl then ltr";
  before: string;
  after: string;
};

export const SIDES: Sides[] = [
  { dir: "ltr", before: "T0w", after: "T2w" },
  { dir: "rtl", before: "אבג", after: "דהו" },
  { dir: "ltr then rtl", before: "T0w", after: "דהו" },
  { dir: "rtl then ltr", before: "אבג", after: "T2w" },
];

export const isRtl = (word: string) => /[֐-׿]/.test(word);

const LI = (middle: string) =>
  `<ul><li>Pw</li><li>${middle}</li><li>Nw</li></ul>`;

/** A container with a rule between two words. */
export type ArrowContainer = {
  name: string;
  html: (before: string, after: string) => string;
  lined: boolean;
};

export const ARROW_CONTAINERS: ArrowContainer[] = [
  { name: "root", html: (a, b) => `<p>${a}</p><hr><p>${b}</p>`, lined: false },
  {
    name: "beside lists",
    html: (a, b) => `<ul><li>${a}</li></ul><hr><ul><li>${b}</li></ul>`,
    lined: false,
  },
  {
    name: "beside headings",
    html: (a, b) => `<h3>${a}</h3><hr><h3>${b}</h3>`,
    lined: false,
  },
  {
    name: "quote between paragraphs",
    html: (a, b) => `<blockquote><p>${a}</p><hr><p>${b}</p></blockquote>`,
    lined: false,
  },
  { name: "lined TRT", html: (a, b) => LI(`${a}<hr>${b}`), lined: true },
  {
    name: "lined quote",
    html: (a, b) => `<blockquote>${a}<hr>${b}</blockquote>`,
    lined: true,
  },
  {
    name: "nested item",
    html: (a, b) => `<ul><li>Aw<ul><li>${a}<hr>${b}</li></ul></li></ul>`,
    lined: true,
  },
];

/**
 * Cells `<base>` already meets (Task 2's fixture, and these tests run
 * against `<base>`'s code): an arrow from a text's edge onto the rule, then
 * the same key or the other key, in content of one direction in a lined
 * container (T29.2); and, where the rule stands beside a paragraph, a
 * heading, a quote's paragraph or a line, from left-to-right text, also
 * when the text on the other side is right to left (there the key's motion
 * is Lexical's own rule for a node selection: ArrowLeft to the previous
 * place, ArrowRight to the next).
 */
export const isStepControl = (
  container: ArrowContainer,
  sides: Sides,
  fromBefore: boolean
) =>
  (container.lined && (sides.dir === "ltr" || sides.dir === "rtl")) ||
  (container.name !== "beside lists" &&
    (sides.dir === "ltr" ||
      (sides.dir === "ltr then rtl" && fromBefore) ||
      (sides.dir === "rtl then ltr" && fromBefore === false)));

/**
 * The no-wait walks `<base>` already meets (these tests run against
 * `<base>`'s code), by direction, start and key.
 */
export const NO_WAIT_CONTROLS = new Set([
  "ltr then rtl, from T0w's end, then the same key",
  "ltr then rtl, from T0w's end, then the other key",
  "ltr then rtl, from דהו's start, then the other key",
  "rtl then ltr, from T2w's start, then the same key",
  "rtl then ltr, from T2w's start, then the other key",
]);

/** Check 3: a link at a block's edge beside a root rule. */
const A = (text: string) => `<a href="https://example.org/a">${text}</a>`;
export type LinkCell = {
  name: string;
  stored: string;
  /** Where the walk starts: the link's text at its end or start. */
  offset: number;
  key: "ArrowRight" | "ArrowLeft";
  /** The caret after the next press, past the rule. */
  past: string;
};
export const LINK_CELLS: LinkCell[] = [
  {
    name: "a link at a heading's end, a rule after",
    stored: `<h2>H0w${A("Lw")}</h2><hr><p>T2w</p>`,
    offset: 2,
    key: "ArrowRight",
    past: "text:T2w@0",
  },
  {
    name: "a link alone in a heading, a rule after",
    stored: `<h2>${A("Lw")}</h2><hr><p>T2w</p>`,
    offset: 2,
    key: "ArrowRight",
    past: "text:T2w@0",
  },
  {
    name: "a link at a paragraph's end, a rule after",
    stored: `<p>T0w${A("Lw")}</p><hr><p>T2w</p>`,
    offset: 2,
    key: "ArrowRight",
    past: "text:T2w@0",
  },
  {
    name: "a link at a heading's start, a rule before",
    stored: `<p>T0w</p><hr><h2>${A("Lw")}H2w</h2>`,
    offset: 0,
    key: "ArrowLeft",
    past: "text:T0w@3",
  },
  {
    name: "a link at a paragraph's start, a rule before",
    stored: `<p>T0w</p><hr><p>${A("Lw")}T2w</p>`,
    offset: 0,
    key: "ArrowLeft",
    past: "text:T0w@3",
  },
];

/**
 * D15, K8, U1, U2 (T81.4): a letter, `beforeinput` insertText and a
 * composition with a rule node-selected land at the twin caret and the
 * rule stays.
 */
export type TypingCell = {
  container: string;
  stored: string;
  /** How the rule is selected. */
  select:
    | { by: "press"; nth?: number; shiftPress?: number }
    | {
        by: "arrow";
        word: string;
        offset?: number;
        key: "ArrowRight" | "ArrowLeft";
      };
  /** The write of a letter `k` (a composition of `a` writes the same with `a`). */
  letter: string;
  /** The caret after the letter (`k`; for the composition the same with `a`). */
  caret: string;
  /** The cells `<base>` already meets, for the letter and for a composition. */
  control?: { letter?: true; composition?: true };
};

export const TYPING_CELLS: TypingCell[] = [
  {
    container: "root",
    stored: "<p>T0w</p><hr><p>T2w</p>",
    select: { by: "press" },
    letter: "<p>T0w</p><hr /><p>kT2w</p>",
    caret: "text:kT2w@1",
  },
  {
    container: "root",
    stored: "<p>T0w</p><hr><p>T2w</p>",
    select: { by: "arrow", word: "T0w", key: "ArrowRight" },
    letter: "<p>T0w</p><hr /><p>kT2w</p>",
    caret: "text:kT2w@1",
  },
  {
    container: "root",
    stored: "<p>T0w</p><hr><p>T2w</p>",
    select: { by: "arrow", word: "T2w", offset: 0, key: "ArrowLeft" },
    letter: "<p>T0w</p><hr /><p>kT2w</p>",
    caret: "text:kT2w@1",
  },
  {
    container: "root, right to left",
    stored: "<p>אבג</p><hr><p>דהו</p>",
    select: { by: "press" },
    letter: "<p>אבג</p><hr /><p>kדהו</p>",
    caret: "text:kדהו@1",
  },
  {
    container: "root, the rule first",
    stored: "<hr><p>T1w</p>",
    select: { by: "press" },
    letter: "<hr /><p>kT1w</p>",
    caret: "text:kT1w@1",
  },
  {
    container: "root, the rule last (U1)",
    stored: "<p>T0w</p><hr>",
    select: { by: "press" },
    letter: "<p>T0w</p><hr /><p>k</p>",
    caret: "text:k@1",
  },
  {
    container: "root, the rule last (U1)",
    stored: "<p>T0w</p><hr>",
    select: { by: "arrow", word: "T0w", key: "ArrowRight" },
    letter: "<p>T0w</p><hr /><p>k</p>",
    caret: "text:k@1",
  },
  {
    container: "root, the first of two rules (U1)",
    stored: "<p>T0w</p><hr><hr><p>T3w</p>",
    select: { by: "press" },
    letter: "<p>T0w</p><hr /><p>k</p><hr /><p>T3w</p>",
    caret: "text:k@1",
  },
  {
    container: "root, two rules selected (U2)",
    stored: "<p>T0w</p><hr><hr><p>T3w</p>",
    select: { by: "press", shiftPress: 1 },
    letter: "<p>T0w</p><hr /><hr /><p>kT3w</p>",
    caret: "text:kT3w@1",
  },
  {
    container: "beside lists",
    stored: "<ul><li>Pw</li></ul><hr><ul><li>Nw</li></ul>",
    select: { by: "press" },
    letter: "<ul><li>Pw</li></ul><hr /><ul><li>kNw</li></ul>",
    caret: "text:kNw@1",
  },
  {
    container: "beside headings",
    stored: "<h3>H0w</h3><hr><h3>H2w</h3>",
    select: { by: "arrow", word: "H0w", key: "ArrowRight" },
    letter: "<h3>H0w</h3><hr /><h3>kH2w</h3>",
    caret: "text:kH2w@1",
  },
  {
    container: "quote between paragraphs",
    stored: "<blockquote><p>Q0w</p><hr><p>Q2w</p></blockquote>",
    select: { by: "press" },
    letter: "<blockquote><p>Q0w</p><hr /><p>kQ2w</p></blockquote>",
    caret: "text:kQ2w@1",
  },
  {
    container: "quote, the rule last (U1)",
    stored: "<blockquote><p>Q0w</p><hr></blockquote><p>T2w</p>",
    select: { by: "press" },
    letter: "<blockquote><p>Q0w</p><hr /><p>k</p></blockquote><p>T2w</p>",
    caret: "text:k@1",
  },
  {
    container: "lined TRT",
    stored: LI("T0w<hr>T2w"),
    select: { by: "press" },
    letter: "<ul><li>Pw</li><li>T0w<hr />kT2w</li><li>Nw</li></ul>",
    caret: "text:kT2w@1",
    control: { letter: true },
  },
  {
    container: "lined TR",
    stored: LI("T0w<hr>"),
    select: { by: "arrow", word: "T0w", key: "ArrowRight" },
    letter: "<ul><li>Pw</li><li>T0w<hr />k</li><li>Nw</li></ul>",
    caret: "text:k@1",
    control: { letter: true },
  },
  {
    container: "nested item",
    stored: "<ul><li>Aw<ul><li>T0w<hr>T2w</li></ul></li></ul>",
    select: { by: "press" },
    letter: "<ul><li>Aw<ul><li>T0w<hr />kT2w</li></ul></li></ul>",
    caret: "text:kT2w@1",
    control: { letter: true },
  },
];

/** D15: an image or a figure selected: typed and composed text as at `<base>`. */
export type ImageTypingCell = {
  container: string;
  stored: string;
  word: string;
  offset?: number;
  key: "ArrowRight" | "ArrowLeft";
  letter: string;
  /** The write of a composition of `a`. */
  composed: string;
  caret: string;
};
const IMG =
  '<img src="https://cdn.example.org/x.png" alt="" width="2" height="3" />';
const FIG = `<figure><img src="https://cdn.example.org/f.png" alt="F" width="2" height="3" /><figcaption>Fc</figcaption></figure>`;
export const IMAGE_TYPING_CELLS: ImageTypingCell[] = [
  {
    container: "an image in a root paragraph, selected from before",
    stored: `<p>T0w${IMG}T2w</p>`,
    word: "T0w",
    key: "ArrowRight",
    letter: "<p>T0w<img />kT2w</p>",
    composed: "<p>T0w<img />aT2w</p>",
    caret: "text:kT2w@1",
  },
  {
    container: "an image in a root paragraph, selected from after",
    stored: `<p>T0w${IMG}T2w</p>`,
    word: "T2w",
    offset: 0,
    key: "ArrowLeft",
    letter: "<p>T0wk<img />T2w</p>",
    composed: "<p>T0wa<img />T2w</p>",
    caret: "text:T0wk@4",
  },
  {
    container: "an image in a lined item",
    stored: LI(`T0w${IMG}T2w<hr>`),
    word: "T0w",
    key: "ArrowRight",
    letter: "<ul><li>Pw</li><li>T0w<img />kT2w<hr /></li><li>Nw</li></ul>",
    composed: "<ul><li>Pw</li><li>T0w<img />aT2w<hr /></li><li>Nw</li></ul>",
    caret: "text:kT2w@1",
  },
  {
    container: "a figure in the root",
    stored: `<p>T0w</p>${FIG}<p>T2w</p>`,
    word: "T0w",
    key: "ArrowRight",
    letter: `<p>T0w</p><figure><img /><figcaption>Fc</figcaption></figure><p>kT2w</p>`,
    composed: `<p>T0w</p><figure><img /><figcaption>Fc</figcaption></figure><p>aT2w</p>`,
    caret: "text:kT2w@1",
  },
];

/**
 * K8, U1, the edge-caret row (after the independent check): an arrow
 * pressed again after the step onto a rule with no text place beyond it
 * in the key's direction. The second press leaves the caret on the point
 * beyond the rule, as at `<base>`; a third press of the same key goes on
 * to the next text beyond the caret's container, or stays where the
 * content has none; the other key steps back onto the rule. A letter typed
 * at that point goes in a new paragraph made there (U1).
 */
export type NoTextPlaceArrowCell = {
  name: string;
  stored: string;
  /** Where the walk starts: the end (or `offset`) of a word, or a press on the rule. */
  from: { word: string; offset?: number } | "press";
  /** The keys pressed before the measured one, each with the caret it leaves. */
  path: Array<{ key: "ArrowLeft" | "ArrowRight"; caret: string }>;
  key: "ArrowLeft" | "ArrowRight";
  caret: string;
  /** The value after a letter typed once the key, undo and redo are done. */
  typed: string;
  control?: true;
};

const R = "ArrowRight" as const;
const L = "ArrowLeft" as const;
const RULE = "node:horizontalrule";
const HE = "אבג";
const QUOTE_LAST = "<blockquote><p>X1w</p><hr></blockquote><p>Nw</p>";
const QUOTE_IN_ITEM =
  "<ul><li>Pw</li><li><blockquote><p>X1w</p><hr></blockquote></li><li>Nw</li></ul>";
const steps = (key: "ArrowLeft" | "ArrowRight", ...carets: string[]) =>
  carets.map((caret) => ({ key, caret }));

export const NO_TEXT_PLACE_ARROW_CELLS: NoTextPlaceArrowCell[] = [
  // the second press
  {
    name: "rule last at the root, from T0w's end: ArrowRight again",
    stored: "<p>T0w</p><hr>",
    from: { word: "T0w" },
    path: steps(R, RULE),
    key: R,
    caret: "element:root@2",
    typed: "<p>T0w</p><hr /><p>k</p>",
    control: true,
  },
  {
    name: "rule last at the root, the rule pressed: ArrowRight",
    stored: "<p>T0w</p><hr>",
    from: "press",
    path: [],
    key: R,
    caret: "element:root@2",
    typed: "<p>T0w</p><hr /><p>k</p>",
    control: true,
  },
  {
    name: "rule last after two paragraphs, from T1w's end: ArrowRight again",
    stored: "<p>T0w</p><p>T1w</p><hr>",
    from: { word: "T1w" },
    path: steps(R, RULE),
    key: R,
    caret: "element:root@3",
    typed: "<p>T0w</p><p>T1w</p><hr /><p>k</p>",
    control: true,
  },
  {
    name: "rule last after a list, from Pw's end: ArrowRight again",
    stored: "<ul><li>Pw</li></ul><hr>",
    from: { word: "Pw" },
    path: steps(R, RULE),
    key: R,
    caret: "element:root@2",
    typed: "<ul><li>Pw</li></ul><hr /><p>k</p>",
  },
  {
    name: "two rules last, from T0w's end: ArrowRight past both",
    stored: "<p>T0w</p><hr><hr>",
    from: { word: "T0w" },
    path: steps(R, RULE, "element:root@2", RULE),
    key: R,
    caret: "element:root@3",
    typed: "<p>T0w</p><hr /><hr /><p>k</p>",
    control: true,
  },
  {
    name: "rule first at the root, from T1w's start: ArrowLeft again",
    stored: "<hr><p>T1w</p>",
    from: { word: "T1w", offset: 0 },
    path: steps(L, RULE),
    key: L,
    caret: "element:root@0",
    typed: "<p>k</p><hr /><p>T1w</p>",
    control: true,
  },
  {
    name: "rule first at the root, the rule pressed: ArrowLeft",
    stored: "<hr><p>T1w</p>",
    from: "press",
    path: [],
    key: L,
    caret: "element:root@0",
    typed: "<p>k</p><hr /><p>T1w</p>",
    control: true,
  },
  {
    name: "rule last in a quote, from X1w's end: ArrowRight again",
    stored: QUOTE_LAST,
    from: { word: "X1w" },
    path: steps(R, RULE),
    key: R,
    caret: "element:quote@2",
    typed: "<blockquote><p>X1w</p><hr /><p>k</p></blockquote><p>Nw</p>",
  },
  {
    name: "right-to-left, rule last at the root, from the word's end: ArrowLeft again",
    stored: `<p dir="rtl">${HE}</p><hr>`,
    from: { word: HE },
    path: steps(L, RULE),
    key: L,
    caret: "element:root@2",
    typed: `<p>${HE}</p><hr /><p>k</p>`,
  },
  {
    name: "right-to-left, rule first at the root, from the word's start: ArrowRight again",
    stored: `<hr><p dir="rtl">${HE}</p>`,
    from: { word: HE, offset: 0 },
    path: steps(R, RULE),
    key: R,
    caret: "element:root@0",
    typed: `<p>k</p><hr /><p>${HE}</p>`,
  },
  // the third press of the same key
  {
    name: "rule last at the root, from T0w's end: ArrowRight a third time",
    stored: "<p>T0w</p><hr>",
    from: { word: "T0w" },
    path: steps(R, RULE, "element:root@2"),
    key: R,
    caret: "element:root@2",
    typed: "<p>T0w</p><hr /><p>k</p>",
  },
  {
    name: "two rules last, from T0w's end: ArrowRight once more past both",
    stored: "<p>T0w</p><hr><hr>",
    from: { word: "T0w" },
    path: steps(R, RULE, "element:root@2", RULE, "element:root@3"),
    key: R,
    caret: "element:root@3",
    typed: "<p>T0w</p><hr /><hr /><p>k</p>",
  },
  {
    name: "rule first at the root, from T1w's start: ArrowLeft a third time",
    stored: "<hr><p>T1w</p>",
    from: { word: "T1w", offset: 0 },
    path: steps(L, RULE, "element:root@0"),
    key: L,
    caret: "element:root@0",
    typed: "<p>k</p><hr /><p>T1w</p>",
    control: true,
  },
  {
    name: "rule last in a quote, from X1w's end: ArrowRight a third time",
    stored: QUOTE_LAST,
    from: { word: "X1w" },
    path: steps(R, RULE, "element:quote@2"),
    key: R,
    caret: "text:Nw@0",
    typed: "<blockquote><p>X1w</p><hr /></blockquote><p>kNw</p>",
  },
  {
    name: "rule last in a quote in an item, from X1w's end: ArrowRight a third time",
    stored: QUOTE_IN_ITEM,
    from: { word: "X1w" },
    path: steps(R, RULE, "element:quote@2"),
    key: R,
    caret: "text:Nw@0",
    typed:
      "<ul><li>Pw</li><li><blockquote><p>X1w</p><hr /></blockquote></li><li>kNw</li></ul>",
  },
  {
    name: "right-to-left, rule last at the root, from the word's end: ArrowLeft a third time",
    stored: `<p dir="rtl">${HE}</p><hr>`,
    from: { word: HE },
    path: steps(L, RULE, "element:root@2"),
    key: L,
    caret: "element:root@2",
    typed: `<p>${HE}</p><hr /><p>k</p>`,
  },
  {
    name: "right-to-left, rule first at the root, from the word's start: ArrowRight a third time",
    stored: `<hr><p dir="rtl">${HE}</p>`,
    from: { word: HE, offset: 0 },
    path: steps(R, RULE, "element:root@0"),
    key: R,
    caret: "element:root@0",
    typed: `<p>k</p><hr /><p>${HE}</p>`,
  },
  // the other key
  {
    name: "rule last at the root, from T0w's end: ArrowRight twice, then ArrowLeft",
    stored: "<p>T0w</p><hr>",
    from: { word: "T0w" },
    path: steps(R, RULE, "element:root@2"),
    key: L,
    caret: RULE,
    typed: "<p>T0w</p><hr /><p>k</p>",
  },
  {
    name: "rule first at the root, from T1w's start: ArrowLeft twice, then ArrowRight",
    stored: "<hr><p>T1w</p>",
    from: { word: "T1w", offset: 0 },
    path: steps(L, RULE, "element:root@0"),
    key: R,
    caret: RULE,
    typed: "<hr /><p>kT1w</p>",
  },
  {
    name: "rule last in a quote, from X1w's end: ArrowRight twice, then ArrowLeft",
    stored: QUOTE_LAST,
    from: { word: "X1w" },
    path: steps(R, RULE, "element:quote@2"),
    key: L,
    caret: RULE,
    typed: "<blockquote><p>X1w</p><hr /><p>k</p></blockquote><p>Nw</p>",
  },
  {
    name: "right-to-left, rule last at the root, from the word's end: ArrowLeft twice, then ArrowRight",
    stored: `<p dir="rtl">${HE}</p><hr>`,
    from: { word: HE },
    path: steps(L, RULE, "element:root@2"),
    key: R,
    caret: RULE,
    typed: `<p>${HE}</p><hr /><p>k</p>`,
  },
  {
    name: "right-to-left, rule first at the root, from the word's start: ArrowRight twice, then ArrowLeft",
    stored: `<hr><p dir="rtl">${HE}</p>`,
    from: { word: HE, offset: 0 },
    path: steps(R, RULE, "element:root@0"),
    key: L,
    caret: RULE,
    typed: `<hr /><p>k${HE}</p>`,
  },
];
