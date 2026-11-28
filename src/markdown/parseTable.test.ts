import { describe, expect, it } from "vitest";
import {
  cellContentRanges,
  isDelimiterRow,
  rowCellRanges,
  structuralPipeIndices,
  untrimmedCellRanges,
} from "./parseTable";

describe("isDelimiterRow", () => {
  it("accepts GFM delimiter rows with optional alignment colons", () => {
    expect(isDelimiterRow("|-|")).toBe(true);
    expect(isDelimiterRow("| :-- | :-: | --: |")).toBe(true);
    expect(isDelimiterRow("--- | ---")).toBe(true);
  });

  it("rejects rules, plain text and rows with text cells", () => {
    expect(isDelimiterRow("---")).toBe(false);
    expect(isDelimiterRow("plain")).toBe(false);
    expect(isDelimiterRow("| a | --- |")).toBe(false);
  });
});

describe("table row cells", () => {
  it("splits cells but keeps wiki aliases, code and escapes together", () => {
    const line = "| [[A|B]] | `a|b` | c \\| d |";
    expect(
      untrimmedCellRanges(line).map((cell) => line.slice(cell.from, cell.to)),
    ).toEqual([" [[A|B]] ", " `a|b` ", " c \\| d "]);
    expect(structuralPipeIndices(line)).toEqual([0, 10, 18, 27]);
  });

  it("returns trimmed relative and absolute cell content ranges", () => {
    expect(rowCellRanges("| a |  bb |")).toEqual([
      { from: 2, to: 3 },
      { from: 7, to: 9 },
    ]);
    expect(cellContentRanges("x\n| a |", { from: 2, to: 7 })).toEqual([
      { from: 4, to: 5 },
    ]);
  });
});
