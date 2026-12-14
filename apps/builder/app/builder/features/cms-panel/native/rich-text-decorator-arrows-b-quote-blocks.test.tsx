// R2, Task 19 (U16 and U17, F2 and F3 of the fourth independent check):
// Divider beside a quote's empty heading or code block, and beside a quote
// of only empty blocks that shares a list item with text, leaves no quote,
// item or list that it emptied. The cells and their reading are in
// `rich-text-decorator-cells-quote-blocks.ts`. Every cell goes through
// `expectEdit`: the write, one onChange, the caret, undo (the selection
// before the press, a range with its direction), redo, the letter after,
// no console error, each step under 2,000 ms and the fixed point. A cell
// `<base>` already meets is titled a control. The file name's `arrows-b`
// prefix places it in the decorators-b project
// (`apps/builder/vitest.config.ts`).
import { describe, expect, test } from "vitest";
import {
  QUOTE_BLOCK_CELLS,
  QUOTE_BLOCK_PLACES,
  type QuoteBlockCell,
} from "./rich-text-decorator-cells-quote-blocks";
import { button, caretKey, expectEdit, then } from "./rich-text-line-test-kit";

const PRESS = ["", ", after one Divider", ", after two Dividers"];

const titleOf = (cell: QuoteBlockCell) =>
  `${cell.by}: Divider in ${cell.stored}, ${cell.place}${PRESS[cell.presses]}`;

describe("U16, U17: Divider beside a quote's empty blocks", () => {
  for (const cell of QUOTE_BLOCK_CELLS) {
    test(titleOf(cell), async () => {
      const presses = Array.from({ length: cell.presses }, () =>
        button("Divider")
      );
      await expectEdit({
        stored: cell.stored,
        place: then(QUOTE_BLOCK_PLACES[cell.place], ...presses, async () => {
          expect(caretKey(), "the selection before the press").toBe(
            cell.placed
          );
        }),
        action: button("Divider"),
        write: cell.write,
        caret: cell.caret,
        typed: cell.typed,
        source: cell.by,
      });
    });
  }
});
