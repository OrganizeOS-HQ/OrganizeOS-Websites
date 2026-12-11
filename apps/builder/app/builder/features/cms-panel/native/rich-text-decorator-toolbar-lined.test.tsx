// R2, Task 9 (T3, F5; D15's third bullet): with a rule or an image
// node-selected in a lined container, Block type, the list buttons, Link,
// Divider and Image act as at a collapsed caret directly after the node (its
// twin caret), in one update: one onChange, one undo step that restores the
// state before with the node selected, a redo equal to the write. Each cell also runs the command at
// the twin caret placed in the same run and asserts the same result (Step
// 3). The lined containers and a nested item here, with the node grid's
// two image shapes (QI, TQI: an image that ends its line, case 1).
import { describe, test } from "vitest";
import { TOOLBAR_CELLS } from "./rich-text-decorator-cells-toolbar";
import {
  fileOf,
  toolbarCellTest,
  toolbarCellTitle,
} from "./rich-text-decorator-cells-toolbar-places";

describe("T3: the toolbar with a node selected in a lined container acts at its twin caret", () => {
  for (const cell of TOOLBAR_CELLS.filter(
    (each) => fileOf(each.container) === "lined"
  )) {
    test(toolbarCellTitle(cell), () => toolbarCellTest(cell));
  }
});
