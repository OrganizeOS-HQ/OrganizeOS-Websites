// R2, Task 11: the vertical walks past a rule (K8: an arrow passes a rule).
// ArrowDown from the start of the text before the rule and ArrowUp from the
// end of the text after it, one and two presses, then a letter: each stop
// and the letter equal Task 11's measurement at `<base>`, in every container
// and direction of text (controls; Up and Down never stop on a rule).
// ArrowUp from a line's end lands at the browser's column in the line above,
// which follows the glyph widths of the machine's fonts: those cells compare
// the text the caret stands in and the write without the typed letter.
import { describe, expect, test } from "vitest";
import {
  at,
  caretKey,
  keys,
  letter,
  mount,
  short,
} from "./rich-text-line-test-kit";
import { lastHtml } from "./rich-text-test-harness";
import { ARROW_CONTAINERS, SIDES } from "./rich-text-decorator-cells-arrows";
import vertical from "./__fixtures__/rich-text-decorator-base-arrows-vertical.json";

type Stop = { stored: string; caret: string; write: string };
const STOPS = vertical as Record<string, Stop>;

/** The caret's node, without the offset in it. */
const caretNode = (caret: string) => caret.replace(/@\d+$/, "");

/** A write without the typed letter (no word of these cells holds one). */
const withoutLetter = (write: string) =>
  write
    .replaceAll("blockquote", "\u0000")
    .replaceAll("k", "")
    .replaceAll("\u0000", "blockquote");

describe("K8: Up and Down pass a rule", () => {
  for (const container of ARROW_CONTAINERS) {
    for (const sides of SIDES) {
      test(`control: ${container.name}, ${sides.dir}`, async () => {
        const differ: string[] = [];
        for (const [word, offset, key] of [
          [sides.before, 0, "ArrowDown"],
          [sides.after, undefined, "ArrowUp"],
        ] as const) {
          for (const presses of [1, 2]) {
            const id = `K8 ${container.name}, ${sides.dir} | click in ${word}@${offset ?? "end"} | ${key} x${presses}, then a letter`;
            const stop = STOPS[id];
            expect(stop, id).toBeDefined();
            const stored = container.html(sides.before, sides.after);
            expect(stored, `${id}: stored`).toBe(stop.stored);
            const onChange = await mount(stored);
            await at(word, offset)();
            for (let press = 0; press < presses; press += 1) {
              await keys(`{${key}}`)();
            }
            const caret = caretKey();
            await letter();
            const write = short(lastHtml(onChange));
            const same =
              key === "ArrowUp"
                ? caretNode(caret) === caretNode(stop.caret) &&
                  write !== undefined &&
                  write.split("k").length === stop.write.split("k").length &&
                  withoutLetter(write) === withoutLetter(stop.write)
                : caret === stop.caret && write === stop.write;
            if (same === false) {
              differ.push(
                `${id}: ${caret} ${write} | ${stop.caret} ${stop.write}`
              );
            }
          }
        }
        expect(differ).toEqual([]);
      }, 60_000);
    }
  }
});
