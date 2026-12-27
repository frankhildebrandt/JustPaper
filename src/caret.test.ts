import { describe, expect, it } from "vitest";
import { offsetAfterPage } from "./caret";

describe("offsetAfterPage", () => {
  it("keeps the column on the target line", () => {
    expect(offsetAfterPage("aaa\nbbb\nccc", 2, 1, 1, 65)).toBe(6);
  });

  it("clamps to the document start and end", () => {
    expect(offsetAfterPage("a\nb", 2, -1, 9, 65)).toBe(0);
    expect(offsetAfterPage("a\nb", 0, 1, 9, 65)).toBe(2);
  });

  it("counts wrapped segments as visual lines", () => {
    expect(offsetAfterPage("abcdefgh\nxy", 0, 1, 1, 4)).toBe(4);
  });
});
