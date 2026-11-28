import { describe, expect, it } from "vitest";
import { glyphRanges } from "./glyphRanges";

describe("glyphRanges", () => {
  it("returns one range per UTF-16 code unit for BMP text", () => {
    expect(glyphRanges("ab")).toEqual([
      { from: 0, to: 1 },
      { from: 1, to: 2 },
    ]);
  });

  it("keeps a surrogate pair such as an emoji in one glyph", () => {
    expect(glyphRanges("😀a🎉")).toEqual([
      { from: 0, to: 2 },
      { from: 2, to: 3 },
      { from: 3, to: 5 },
    ]);
  });

  it("treats lone surrogates as single units", () => {
    expect(glyphRanges("a\uD83D")).toEqual([
      { from: 0, to: 1 },
      { from: 1, to: 2 },
    ]);
  });
});
