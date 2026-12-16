// R2, Task 18 (U14, D1 of the third independent check): Divider beside an
// empty paragraph of a quote leaves no quote, item or list copy that holds
// only empty paragraphs (T2 over U5 inside a quote). The cells and their
// reading are in `rich-text-decorator-cells-quote-empty.ts`. Every cell
// goes through `expectEdit`: the write, one onChange, the caret, undo (the
// selection before the press, a range with its direction), redo, the
// letter after, no console error, each step under 2,000 ms and the fixed
// point. A cell `<base>` already meets is titled a control.
import { describe, expect, test } from "vitest";
import {
  QUOTE_EMPTY_CELLS,
  QUOTE_EMPTY_PLACES,
  type QuoteEmptyCell,
} from "./rich-text-decorator-cells-quote-empty";
import { button, caretKey, expectEdit, then } from "./rich-text-line-test-kit";

const PRESS = ["", ", after one Divider", ", after two Dividers"];

const titleOf = (cell: QuoteEmptyCell) =>
  `${cell.by}: Divider in ${cell.stored}, ${cell.place}${PRESS[cell.presses]}`;

describe("U14: Divider beside an empty paragraph of a quote", () => {
  for (const cell of QUOTE_EMPTY_CELLS) {
    test(titleOf(cell), async () => {
      const presses = Array.from({ length: cell.presses }, () =>
        button("Divider")
      );
      await expectEdit({
        stored: cell.stored,
        place: then(QUOTE_EMPTY_PLACES[cell.place], ...presses, async () => {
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
