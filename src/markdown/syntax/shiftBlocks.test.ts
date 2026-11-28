import { describe, expect, it } from "vitest";
import { parseMarkdown } from "../parse";
import { shiftBlocks } from "./shiftBlocks";

describe("shiftBlocks", () => {
  it("moves every offset but keeps heading levels", () => {
    const source = "## **Hi** [[A|b]]\n- [x] t\n|a|\n|-|\n|`c`|";
    const padding = "\n\n\n";
    expect(shiftBlocks(parseMarkdown(source), padding.length)).toEqual(
      parseMarkdown(padding + source),
    );
  });

  it("returns a new array with the same blocks for a zero shift", () => {
    const blocks = parseMarkdown("text");
    const same = shiftBlocks(blocks, 0);
    expect(same).not.toBe(blocks);
    expect(same[0]).toBe(blocks[0]);
  });
});
