// R2, Task 9: the containers of the toolbar table (Task 2 Step 1), each with
// its stored value, the routes that node-select its node, and the twin caret
// (the place a person or the code puts a collapsed caret directly after the
// node), and the steps that place them.
import { expect } from "vitest";
import { act } from "react-dom/test-utils";
import { userEvent } from "@vitest/browser/context";
import {
  $createNodeSelection,
  $getRoot,
  $getSelection,
  $isElementNode,
  $isNodeSelection,
  $setSelection,
  type LexicalNode,
} from "lexical";
import {
  IMG,
  LI,
  at,
  blockType,
  button,
  caretKey,
  expectEdit,
  imageButton,
  link,
  recordEdit,
  setUpload,
  shiftPress,
  short,
  type Step,
} from "./rich-text-line-test-kit";
import type { ToolbarCell } from "./rich-text-decorator-cells-toolbar";
import { editable, editorOf, settle } from "./rich-text-test-harness";

/** A route to a node selection. */
export type Select =
  /** A real press on the `nth` rule. */
  | { press: number }
  /** A real click in `word` at `offset` (its end when left out), then `arrow` until a node is selected. */
  | { arrow: "ArrowRight" | "ArrowLeft"; word: string; offset?: number }
  /** A real press on rule 0, then a Shift+press on rule `shift` (U2). */
  | { press: number; shift: number }
  /** The first node of `code` node-selected by code. */
  | { code: "horizontalrule" | "cms-image" };

/** The twin caret's place. */
export type Twin =
  /** A real click in `word` at `offset`. */
  | { click: string; offset: number }
  /** The element point `offset` on the `nth` node of `on`, by code. */
  | { on: string; offset: number; nth?: number }
  /** The element point directly after the `nth` node of `after`, by code. */
  | { after: string; nth?: number };

export type Container = {
  container: string;
  stored: string;
  selects: Select[];
  /** The twin caret; `case4` where it has no text place (U1). */
  twin: Twin;
  case4?: true;
};

export const FIG =
  '<figure><img src="https://cdn.example.org/f.png" alt="F" width="2" height="3" /><figcaption>Fc</figcaption></figure>';

const right = (word: string): Select => ({ arrow: "ArrowRight", word });
const left = (word: string): Select => ({
  arrow: "ArrowLeft",
  word,
  offset: 0,
});
const click = (word: string): Twin => ({ click: word, offset: 0 });

export const CONTAINERS: Container[] = [
  // rules at the root and in a quote (cases 3 and 4)
  {
    container: "rule in root",
    stored: "<p>T0w</p><hr><p>T2w</p>",
    selects: [{ press: 0 }, right("T0w"), left("T2w")],
    twin: click("T2w"),
  },
  {
    container: "rule in root, first",
    stored: "<hr><p>T1w</p>",
    selects: [{ press: 0 }, left("T1w")],
    twin: click("T1w"),
  },
  {
    container: "rule in root, two rules, the second",
    stored: "<p>T0w</p><hr><hr><p>T3w</p>",
    selects: [{ press: 1 }, left("T3w")],
    twin: click("T3w"),
  },
  {
    container: "rule in root, beside lists",
    stored: "<ul><li>Pw</li></ul><hr><ul><li>Nw</li></ul>",
    // ArrowRight from the list's end stops in its text first (K8 is Task 11's)
    selects: [{ press: 0 }],
    twin: click("Nw"),
  },
  {
    container: "rule in root, beside headings",
    stored: "<h3>H0w</h3><hr><h3>H2w</h3>",
    selects: [{ press: 0 }, right("H0w"), left("H2w")],
    twin: click("H2w"),
  },
  {
    container: "rule in root, beside code",
    stored: "<pre><code>C0w</code></pre><hr><pre><code>C2w</code></pre>",
    selects: [{ press: 0 }, right("C0w"), left("C2w")],
    twin: click("C2w"),
  },
  {
    container: "rule in root, beside quotes",
    stored:
      "<blockquote><p>Q0w</p></blockquote><hr><blockquote><p>Q2w</p></blockquote>",
    // ArrowRight from the quote's end stops in its text first (K8 is Task 11's)
    selects: [{ press: 0 }],
    twin: click("Q2w"),
  },
  {
    container: "rule in quote, between paragraphs",
    stored: "<blockquote><p>Q0w</p><hr><p>Q2w</p></blockquote>",
    selects: [{ press: 0 }, right("Q0w"), left("Q2w")],
    twin: click("Q2w"),
  },
  // rules in lined containers (case 2)
  {
    container: "rule in lined TR",
    stored: LI("T0w<hr>"),
    selects: [{ press: 0 }, right("T0w"), left("Nw")],
    twin: { on: "listitem", offset: 2, nth: 1 },
  },
  {
    container: "rule in lined RT",
    stored: LI("<hr>T1w"),
    selects: [{ press: 0 }, right("Pw"), left("T1w")],
    twin: click("T1w"),
  },
  {
    container: "rule in lined TRT",
    stored: LI("T0w<hr>T2w"),
    selects: [{ press: 0 }, right("T0w"), left("T2w")],
    twin: click("T2w"),
  },
  {
    container: "rule in lined QR",
    stored: LI("<blockquote><p>Q0w</p></blockquote><hr>"),
    selects: [{ press: 0 }, right("Q0w"), left("Nw")],
    twin: { on: "listitem", offset: 2, nth: 1 },
  },
  {
    container: "rule in lined RQ",
    stored: LI("<hr><blockquote><p>Q1w</p></blockquote>"),
    selects: [{ press: 0 }, right("Pw"), left("Q1w")],
    twin: click("Q1w"),
  },
  {
    container: "rule in lined RR, the first",
    stored: LI("<hr><hr>"),
    selects: [{ press: 0 }, right("Pw")],
    twin: { on: "listitem", offset: 1, nth: 1 },
  },
  {
    container: "rule in lined QBR",
    stored: LI("<blockquote><p>Q0w</p></blockquote><br><hr>"),
    selects: [{ press: 0 }, left("Nw")],
    twin: { on: "listitem", offset: 3, nth: 1 },
  },
  {
    container: "rule in lined QTR",
    stored: LI("<blockquote><p>Q0w</p></blockquote>T1w<hr>"),
    selects: [{ press: 0 }, right("T1w"), left("Nw")],
    twin: { on: "listitem", offset: 3, nth: 1 },
  },
  {
    container: "rule in lined quote",
    stored: "<blockquote>X0w<hr>X2w</blockquote>",
    selects: [{ press: 0 }, right("X0w"), left("X2w")],
    twin: click("X2w"),
  },
  {
    container: "rule in nested item",
    stored: "<ul><li>Aw<ul><li>T0w<hr>T2w</li></ul></li></ul>",
    selects: [{ press: 0 }, right("T0w"), left("T2w")],
    twin: click("T2w"),
  },
  // inline images (case 1)
  {
    container: "image in root paragraph",
    stored: `<p>T0w${IMG}T2w</p>`,
    selects: [right("T0w"), left("T2w")],
    twin: click("T2w"),
  },
  {
    container: "image in root paragraph, last",
    stored: `<p>T0w${IMG}</p><p>T1w</p>`,
    selects: [right("T0w"), left("T1w")],
    twin: { on: "paragraph", offset: 2 },
  },
  {
    container: "image in root paragraph, first",
    stored: `<p>${IMG}T1w</p>`,
    selects: [left("T1w")],
    twin: click("T1w"),
  },
  {
    container: "image in item",
    stored: `<ul><li>T0w${IMG}T2w</li></ul>`,
    selects: [right("T0w"), left("T2w")],
    twin: click("T2w"),
  },
  {
    container: "image in quote",
    stored: `<blockquote><p>T0w${IMG}T2w</p></blockquote>`,
    selects: [right("T0w"), left("T2w")],
    twin: click("T2w"),
  },
  {
    container: "image in heading",
    stored: `<h3>H0w${IMG}H2w</h3>`,
    selects: [right("H0w"), left("H2w")],
    twin: click("H2w"),
  },
  {
    container: "image in lined item",
    stored: LI(`T0w${IMG}T2w<hr>`),
    selects: [right("T0w"), left("T2w")],
    twin: click("T2w"),
  },
  // figures (case 3)
  {
    container: "figure in root",
    stored: `<p>T0w</p>${FIG}<p>T2w</p>`,
    selects: [right("T0w"), left("T2w")],
    twin: click("T2w"),
  },
  {
    container: "figure in root, first",
    stored: `${FIG}<p>T1w</p>`,
    selects: [left("T1w")],
    twin: click("T1w"),
  },
  {
    container: "figure in root, beside lists",
    stored: `<ul><li>Pw</li></ul>${FIG}<ul><li>Nw</li></ul>`,
    selects: [right("Pw"), left("Nw")],
    twin: click("Nw"),
  },
  {
    container: "figure in root, beside headings",
    stored: `<h3>H0w</h3>${FIG}<h3>H2w</h3>`,
    selects: [right("H0w"), left("H2w")],
    twin: click("H2w"),
  },
  // case 4 (U1): nothing after the node, or a rule after it
  {
    container: "rule in root, last",
    stored: "<p>T0w</p><hr>",
    selects: [{ press: 0 }, right("T0w")],
    twin: { after: "horizontalrule" },
    case4: true,
  },
  {
    container: "rule in root, two rules, the first",
    stored: "<p>T0w</p><hr><hr><p>T3w</p>",
    selects: [{ press: 0 }, right("T0w")],
    twin: { after: "horizontalrule" },
    case4: true,
  },
  {
    container: "rule in quote, last",
    stored: "<blockquote><p>Q0w</p><hr></blockquote><p>T2w</p>",
    selects: [{ press: 0 }, right("Q0w"), left("T2w")],
    twin: { after: "horizontalrule" },
    case4: true,
  },
  {
    container: "figure in root, last",
    stored: `<p>T0w</p>${FIG}`,
    selects: [right("T0w")],
    twin: { after: "cms-figure" },
    case4: true,
  },
  {
    container: "figure in root, a rule after",
    stored: `<p>T0w</p>${FIG}<hr><p>T3w</p>`,
    selects: [right("T0w")],
    twin: { after: "cms-figure" },
    case4: true,
  },
  // several rules selected (U2): after the last one
  {
    container: "several: two root rules",
    stored: "<p>T0w</p><hr><hr><p>T3w</p>",
    selects: [{ press: 0, shift: 1 }],
    twin: click("T3w"),
  },
  {
    container: "several: two rules in a lined item",
    stored: LI("T0w<hr><hr>T3w"),
    selects: [{ press: 0, shift: 1 }],
    twin: click("T3w"),
  },
  // the node grid's image shapes (no Task 2 row): the image ends its line
  {
    container: "image in QI",
    stored: LI(`<blockquote><p>Q0w</p></blockquote>${IMG}`),
    selects: [{ code: "cms-image" }],
    twin: { after: "cms-image" },
  },
  {
    container: "image in TQI",
    stored: LI(`T0w<blockquote><p>Q1w</p></blockquote>X2w${IMG}`),
    selects: [{ code: "cms-image" }],
    twin: { after: "cms-image" },
  },
];

// ---------------------------------------------------------------------------
// Steps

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

const isNodeSelected = () =>
  editorOf()!
    .getEditorState()
    .read(() => $isNodeSelection($getSelection()));

/** A real click on the field, then `$update` in one update. */
const byCode =
  ($update: () => void): Step =>
  async () => {
    await userEvent.click(editable()!);
    await settle();
    await act(async () => {
      editorOf()!.update($update);
    });
    await settle();
  };

const rule = (nth: number) => {
  const found = editable()!.querySelectorAll<HTMLElement>("hr")[nth];
  expect(found, `rule ${nth}`).toBeDefined();
  return found;
};

export const selectStep = (select: Select): Step => {
  if ("code" in select) {
    return byCode(() => {
      const [node] = $all(select.code);
      expect(node, select.code).toBeDefined();
      const selection = $createNodeSelection();
      selection.add(node.getKey());
      $setSelection(selection);
    });
  }
  if ("press" in select) {
    return async () => {
      await userEvent.click(rule(select.press));
      await settle();
      if ("shift" in select) {
        await shiftPress(rule(select.shift))();
      }
    };
  }
  return async () => {
    await at(select.word, select.offset)();
    for (let press = 0; press < 3; press += 1) {
      await userEvent.keyboard(`{${select.arrow}}`);
      await settle();
      if (isNodeSelected()) {
        return;
      }
    }
  };
};

export const selectName = (select: Select) =>
  "code" in select
    ? "by code"
    : "press" in select
      ? "shift" in select
        ? `press on rule ${select.press}, Shift+press on rule ${select.shift}`
        : `press on rule ${select.press}`
      : `${select.arrow} from ${select.word}`;

export const twinStep = (twin: Twin): Step => {
  if ("click" in twin) {
    return at(twin.click, twin.offset);
  }
  if ("on" in twin) {
    return byCode(() => {
      const found = $all(twin.on)[twin.nth ?? 0];
      expect(found, twin.on).toBeDefined();
      if ($isElementNode(found)) {
        found.select(twin.offset, twin.offset);
      }
    });
  }
  return byCode(() => {
    const found = $all(twin.after)[twin.nth ?? 0];
    expect(found, twin.after).toBeDefined();
    const offset = found.getIndexWithinParent() + 1;
    found.getParentOrThrow().select(offset, offset);
  });
};

export const twinName = (twin: Twin) =>
  "click" in twin
    ? `click in ${twin.click}@${twin.offset}`
    : "on" in twin
      ? `${twin.on} ${twin.nth ?? 0}@${twin.offset} by code`
      : `after ${twin.after} ${twin.nth ?? 0} by code`;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Image, the upload ending after `ms`. */
const imageAfter =
  (ms: number): Step =>
  async () => {
    setUpload(async () => {
      if (ms > 0) {
        await wait(ms);
      }
      return { url: "https://cdn.example.org/x.png", path: "org/x.png" };
    });
    await imageButton();
  };

export type Command =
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
  | "Image 0 ms"
  | "Image 50 ms"
  | "Image 500 ms";

export const COMMANDS: Record<Command, Step> = {
  Paragraph: blockType("Paragraph"),
  "Heading 2": blockType("Heading 2"),
  "Heading 3": blockType("Heading 3"),
  "Heading 4": blockType("Heading 4"),
  Quote: blockType("Quote"),
  Code: blockType("Code"),
  "Bulleted list": button("Bulleted list"),
  "Numbered list": button("Numbered list"),
  Link: link(),
  Divider: button("Divider"),
  "Image 0 ms": imageAfter(0),
  "Image 50 ms": imageAfter(50),
  "Image 500 ms": imageAfter(500),
};

// ---------------------------------------------------------------------------
// The cell test

export const containerOf = (name: string) => {
  const row = CONTAINERS.find((each) => each.container === name);
  expect(row, name).toBeDefined();
  return row!;
};

/** A cell's title: what decides it, the command, the container, the route. */
export const toolbarCellTitle = (cell: ToolbarCell) =>
  `${cell.by}: ${cell.command} with the node selected in ${cell.container}, ${selectName(
    containerOf(cell.container).selects[cell.select]
  )}`;

/**
 * Step 1: the node selection gives the cell's write through `expectEdit`
 * (one onChange, undo restores the state before with the node selection,
 * redo equals the write, the caret and the letter after). Step 3: the same
 * command at the twin caret placed in the same run gives the same result.
 */
export const toolbarCellTest = async (cell: ToolbarCell) => {
  const row = containerOf(cell.container);
  const action = COMMANDS[cell.command];
  const twin = await recordEdit(
    { stored: row.stored, place: twinStep(row.twin), action },
    { short: true }
  );
  const select = selectStep(row.selects[cell.select]);
  const place: Step = async () => {
    await select();
    expect(caretKey(), "a node selection").toMatch(/^node:/);
  };
  if (cell.by.includes("O5")) {
    await expectEdit({
      stored: row.stored,
      place,
      action,
      writeMatches: (written) =>
        expect(short(written), "the same build's twin caret").toBe(twin.write),
    });
    return;
  }
  const record = await expectEdit({
    stored: row.stored,
    place,
    action,
    write: cell.write,
    caret: cell.caret,
    typed: cell.typed,
    source: cell.by,
  });
  expect(twin.write, "the twin caret's write").toBe(cell.write);
  expect(twin.calls, "the twin caret's onChange count").toBe(record.calls);
  if (cell.same === "all") {
    expect(twin.caret, "the twin caret's caret after").toBe(record.caret);
    if (record.typed !== undefined) {
      expect(twin.typed, "the twin caret's letter after").toBe(record.typed);
    }
  }
};

/** The test file a container's cells run in. */
export const fileOf = (container: string): "rules" | "lined" | "images" =>
  container.startsWith("rule in lined") ||
  container.startsWith("rule in nested") ||
  container === "image in QI" ||
  container === "image in TQI"
    ? "lined"
    : container.startsWith("image") || container.startsWith("figure")
      ? "images"
      : "rules";
