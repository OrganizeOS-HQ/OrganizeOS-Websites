// R2, Task 9 (T3, F5; D15's third bullet; U1): with an inline image or a
// figure node-selected, Block type, the list buttons, Link, Divider and
// Image act as at a collapsed caret directly after the node (its twin
// caret), in one update, with the same-build check of each cell (Step 3).
// Image's place is taken when Image is chosen; where the selected node is
// gone when the upload ends the image goes to the end of the content
// (16.25), and a click during the upload does not move it (T95.5).
import { describe, expect, test } from "vitest";
import { act } from "react-dom/test-utils";
import { $getRoot, $isElementNode, type LexicalNode } from "lexical";
import { TOOLBAR_CELLS } from "./rich-text-decorator-cells-toolbar";
import {
  containerOf,
  fileOf,
  selectStep,
  toolbarCellTest,
  toolbarCellTitle,
} from "./rich-text-decorator-cells-toolbar-places";
import {
  at,
  caretKey,
  imageButton,
  recordEdit,
  setUpload,
  short,
} from "./rich-text-line-test-kit";
import { editorOf, settle } from "./rich-text-test-harness";

describe("T3: the toolbar with an image or a figure node-selected acts at its twin caret", () => {
  for (const cell of TOOLBAR_CELLS.filter(
    (each) => fileOf(each.container) === "images"
  )) {
    test(toolbarCellTitle(cell), () => toolbarCellTest(cell));
  }
});

const $removeFirst = (type: string) => {
  const walk = (node: LexicalNode): boolean => {
    if (node.getType() === type) {
      node.remove();
      return true;
    }
    return $isElementNode(node) && node.getChildren().some(walk);
  };
  walk($getRoot());
};

describe("T3: Image's place at a node selection is taken when Image is chosen", () => {
  const row = containerOf("rule in root");
  const pressed = selectStep(row.selects[0]);
  const place = async () => {
    await pressed();
    expect(caretKey(), "a node selection").toBe("node:horizontalrule");
  };

  const upload = (during: () => Promise<void>) => async () => {
    setUpload(async () => {
      await during();
      return { url: "https://cdn.example.org/x.png", path: "org/x.png" };
    });
    await imageButton();
  };

  // `<base>` puts Image at the end of the content at a node selection too
  test("control: 16.25: the selected rule gone when the upload ends, the image goes to the end of the content", async () => {
    const record = await recordEdit({
      stored: row.stored,
      place,
      action: upload(async () => {
        await act(async () => {
          editorOf()!.update(() => $removeFirst("horizontalrule"));
        });
        await settle();
      }),
    });
    // the removal is a step of its own; the insert is the last value
    expect(record.values.map(short), "values").toEqual([
      "<p>T0w</p><p>T2w</p>",
      "<p>T0w</p><p>T2w</p><p><img /></p>",
    ]);
    expect(record.errors, "console errors").toEqual([]);
  });

  test("T95.5: a click in other text during the upload leaves the image at the twin caret", async () => {
    const record = await recordEdit({
      stored: row.stored,
      place,
      action: upload(at("T0w", 1)),
    });
    expect(record.calls, "calls").toBe(1);
    expect(record.write, "write").toBe("<p>T0w</p><hr /><p><img />T2w</p>");
    expect(record.errors, "console errors").toEqual([]);
  });
});
