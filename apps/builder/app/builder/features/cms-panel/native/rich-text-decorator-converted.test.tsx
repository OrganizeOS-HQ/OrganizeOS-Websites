// R2, Task 7: T9 (after Block type or list off at an element caret the
// caret is in the converted block, and a letter typed next lands there) and
// T11 (a point at the start of a line after a line break is after the break
// for Link, Image and Divider). The cells are Task 2 Step 6's, measured at
// `<base>`; a cell `<base>` already meets is titled a control. Every cell
// goes through `expectEdit`: the write, the onChange count, the caret, undo,
// redo, the letter after, no console error, each step under 2,000 ms and
// the fixed point.
import { describe, expect, test } from "vitest";
import { act } from "react-dom/test-utils";
import { userEvent } from "@vitest/browser/context";
import { $getRoot, $isElementNode, type LexicalNode } from "lexical";
import {
  at,
  blockType,
  button,
  expectEdit,
  imageButton,
  itemPoint,
  keys,
  link,
  setUpload,
  type Step,
  then,
} from "./rich-text-line-test-kit";
import { ELEMENT_POINTS, MEETING_POINTS } from "./rich-text-line-cells-grids";
import { editable, editorOf, settle } from "./rich-text-test-harness";
import {
  type ConvertedCell,
  type ConvertedCommand,
  T11_CELLS,
  T9_CELLS,
} from "./rich-text-decorator-cells-converted";

const $first = (type: string) => {
  const walk = (node: LexicalNode): LexicalNode | undefined => {
    if (node.getType() === type) {
      return node;
    }
    return $isElementNode(node)
      ? node
          .getChildren()
          .reduce<LexicalNode | undefined>(
            (found, child) => found ?? walk(child),
            undefined
          )
      : undefined;
  };
  return walk($getRoot());
};

/** A real click on the field, then the element point beside the first rule. */
const besideRule =
  (side: "before" | "after"): Step =>
  async () => {
    await userEvent.click(editable()!);
    await settle();
    await act(async () => {
      editorOf()!.update(() => {
        const rule = $first("horizontalrule");
        expect(rule, "a rule").toBeDefined();
        const offset =
          rule!.getIndexWithinParent() + (side === "after" ? 1 : 0);
        rule!.getParentOrThrow().select(offset, offset);
      });
    });
    await settle();
  };

const PLACES: Record<string, Step> = {
  ...Object.fromEntries(
    [...ELEMENT_POINTS, ...MEETING_POINTS].map(({ point, place }) => [
      point,
      place,
    ])
  ),
  // the same baseline point as the grids' element points, beside a heading
  // or a code block
  "HB el1": itemPoint(1, 1),
  "CB el1": itemPoint(1, 1),
  "HT@1": itemPoint(1, 1),
  "CT@1": itemPoint(1, 1),
  "before the rule": besideRule("before"),
  "after the rule": besideRule("after"),
  "click in H1w@0": at("H1w", 0),
  "click in T1w@0": at("T1w", 0),
  "click in T2w@0": at("T2w", 0),
  "click in T0w@3, ArrowRight": then(at("T0w", 3), keys("{ArrowRight}")),
  "click in T1w@1, ArrowLeft": then(at("T1w", 1), keys("{ArrowLeft}")),
  "click in T2w@0, ArrowLeft": then(at("T2w", 0), keys("{ArrowLeft}")),
};

/** Image, with the upload ending at once. */
const image: Step = async () => {
  setUpload(async () => ({
    url: "https://cdn.example.org/x.png",
    path: "org/x.png",
  }));
  await imageButton();
};

const COMMANDS: Record<ConvertedCommand, Step> = {
  Paragraph: blockType("Paragraph"),
  "Heading 2": blockType("Heading 2"),
  Quote: blockType("Quote"),
  Code: blockType("Code"),
  // the list's own button in a bulleted list: list off
  "list off": button("Bulleted list"),
  Link: link(),
  Image: image,
  Divider: button("Divider"),
};

const titleOf = (cell: ConvertedCell) =>
  `${cell.by === "control" ? "control: " : `${cell.by}: `}${cell.command} at ${cell.point}${
    cell.place === cell.point ? "" : `, ${cell.place}`
  }`;

const cellTest = (cell: ConvertedCell) =>
  test(titleOf(cell), async () => {
    const place = PLACES[cell.place];
    expect(place, `the place ${cell.place}`).toBeDefined();
    await expectEdit({
      stored: cell.stored,
      place,
      action: COMMANDS[cell.command],
      write: cell.write,
      caret: cell.caret,
      typed: cell.typed,
      source: cell.by,
    });
  });

describe("T9: the caret after Block type and list off at an element caret", () => {
  for (const cell of T9_CELLS) {
    cellTest(cell);
  }
});

describe("T11: Link, Image and Divider after a line break", () => {
  for (const cell of T11_CELLS) {
    cellTest(cell);
  }

  test("control: Image at the element point after a break, before an image that leads the line, goes after the break and before that image", async () => {
    setUpload(async () => ({
      url: "https://cdn.example.org/y.png",
      path: "org/y.png",
    }));
    await expectEdit({
      stored:
        '<p>T0w<br><img src="https://cdn.example.org/x.png" alt="" width="2" height="3" />T2w</p>',
      place: PLACES["click in T0w@3, ArrowRight"],
      action: imageButton,
      writeMatches: (written) => {
        const images = [...written.matchAll(/src="([^"]*)"/g)].map(
          ([, src]) => src
        );
        expect(images, "the new image first, after the break").toEqual([
          "https://cdn.example.org/y.png",
          "https://cdn.example.org/x.png",
        ]);
        expect(written.indexOf("<br"), "the break before both").toBeLessThan(
          written.indexOf("<img")
        );
      },
      caret: "element:paragraph@3",
      source: "T11",
    });
  });
});
