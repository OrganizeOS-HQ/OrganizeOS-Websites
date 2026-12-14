// R2, Task 18 (U15, D2 of the third independent check): Block type over a
// range keeps an end that stands in an empty list item, in the block made
// for that item; and Code over a range ending beside an image, which
// leaves the caret in the code block. The cells and their reading are in
// `rich-text-decorator-cells-converted-ranges.ts`. Every cell goes through
// `expectEdit`: the write (none for Paragraph on these items, D19), the
// onChange count, the selection after, undo (the range with its
// direction), redo, the letter after, no console error, each step under
// 2,000 ms and the fixed point. A cell `<base>` already meets is titled a
// control.
import { describe, expect, test } from "vitest";
import {
  CONVERTED_RANGE_CELLS,
  CONVERTED_RANGE_PLACES,
  type ConvertedRangeCell,
} from "./rich-text-decorator-cells-converted-ranges";
import {
  blockType,
  caretKey,
  expectEdit,
  then,
} from "./rich-text-line-test-kit";

const titleOf = (cell: ConvertedRangeCell) =>
  `${cell.by}: ${cell.command} over a range in ${cell.stored}, ${cell.place}`;

describe("U15: Block type over a range with an end in an empty item", () => {
  for (const cell of CONVERTED_RANGE_CELLS) {
    test(titleOf(cell), async () => {
      await expectEdit({
        stored: cell.stored,
        place: then(CONVERTED_RANGE_PLACES[cell.place], async () => {
          expect(caretKey(), "the selection before the command").toBe(
            cell.placed
          );
        }),
        action: blockType(cell.command),
        write: cell.write,
        caret: cell.caret,
        typed: cell.typed,
        source: cell.by,
      });
    });
  }
});
