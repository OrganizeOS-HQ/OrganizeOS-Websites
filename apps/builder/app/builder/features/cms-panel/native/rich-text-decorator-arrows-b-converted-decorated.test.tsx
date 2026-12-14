// R2, Task 19 (U15, F1 of the fourth independent check): Block type over a
// range that also holds a rule or a figure keeps an end that stands in an
// empty list item, in the block made for that item. The cells and their
// reading are in `rich-text-decorator-cells-converted-decorated.ts`. Every
// cell goes through `expectEdit`: the write (none where the command writes
// nothing), the onChange count, the selection after, undo (the range with
// its direction), redo, the letter after, no console error, each step
// under 2,000 ms and the fixed point. A cell `<base>` already meets is
// titled a control. The file name's `arrows-b` prefix places it in the
// decorators-b project (`apps/builder/vitest.config.ts`).
import { describe, expect, test } from "vitest";
import {
  DECORATED_RANGE_CELLS,
  DECORATED_RANGE_PLACES,
  DECORATED_RANGE_SHAPES,
  type DecoratedRangeCell,
} from "./rich-text-decorator-cells-converted-decorated";
import {
  blockType,
  caretKey,
  expectEdit,
  then,
} from "./rich-text-line-test-kit";

const titleOf = (cell: DecoratedRangeCell) =>
  `${cell.by}: ${cell.command} over a range with ${cell.shape}, ${cell.place}`;

describe("U15: Block type over a range that holds a rule or a figure", () => {
  for (const cell of DECORATED_RANGE_CELLS) {
    test(titleOf(cell), async () => {
      await expectEdit({
        stored: DECORATED_RANGE_SHAPES[cell.shape],
        place: then(DECORATED_RANGE_PLACES[cell.place], async () => {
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
