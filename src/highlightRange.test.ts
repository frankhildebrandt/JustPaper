import { describe, expect, it } from "vitest";
import { dimRanges, focusRange, paragraphRanges } from "./highlightRange";

describe("focusRange", () => {
  it("keeps the caret paragraph in focus and treats a blank line as its trailing edge", () => {
    expect(focusRange("one\n\ntwo", 1, "paragraph")).toEqual({
      from: 0,
      to: 5,
    });
  });

  it("does not split a paragraph on a single newline", () => {
    expect(focusRange("one\ntwo", 4, "paragraph")).toEqual({
      from: 0,
      to: 7,
    });
  });

  it("does not let a sentence cross a paragraph boundary", () => {
    expect(focusRange("Hi. There.\n\nBye.", 14, "sentence")).toEqual({
      from: 12,
      to: 16,
    });
  });

  it("does not end a sentence on a period that is not followed by a space", () => {
    expect(focusRange("See v1.2 now.", 1, "sentence")).toEqual({
      from: 0,
      to: 13,
    });
  });

  it("ends a nested heading at the next heading of the same or higher level", () => {
    expect(focusRange("# H1\ntext\n## H2\nmore\n# Next", 17, "headline")).toEqual({
      from: 10,
      to: 21,
    });
  });

  it("keeps nested headings inside a higher-level section", () => {
    expect(focusRange("# H1\ntext\n## H2\nmore\n# Next", 6, "headline")).toEqual({
      from: 0,
      to: 21,
    });
  });

  it("dims nothing when no heading sits above the caret", () => {
    expect(focusRange("intro\n# Title", 1, "headline")).toBeUndefined();
  });
});

describe("dimRanges", () => {
  it("dims the paragraphs that are not under the caret", () => {
    expect(dimRanges("one\n\ntwo", 1, "paragraph")).toEqual([{ from: 5, to: 8 }]);
  });

  it("dims the neighbor behind a line of blanks", () => {
    expect(dimRanges("one\n \t\ntwo", 1, "paragraph")).toEqual([{ from: 7, to: 10 }]);
  });
});

describe("paragraphRanges", () => {
  it("keeps trailing blank lines with the preceding paragraph", () => {
    expect(paragraphRanges("one\n\ntwo\n\nthree")).toEqual([
      { from: 0, to: 5 },
      { from: 5, to: 10 },
      { from: 10, to: 15 },
    ]);
  });

  it.each([" ", "\t", " \t ", "\n  ", "  \n\t"])("splits at blank lines that hold %j", (blanks) => {
    const first = `one\n${blanks}\n`;
    expect(paragraphRanges(`${first}  two\nthree`)).toEqual([
      { from: 0, to: first.length },
      { from: first.length, to: first.length + 11 },
    ]);
  });
});

describe("sentence focus terminators", () => {
  it("ends sentences at question and exclamation marks", () => {
    expect(focusRange("Wer? Ich! Gut.", 6, "sentence")).toEqual({
      from: 5,
      to: 10,
    });
  });

  it("ends a sentence at an ellipsis", () => {
    expect(focusRange("Also\u2026 weiter.", 8, "sentence")).toEqual({
      from: 6,
      to: 13,
    });
  });

  it("does not split after common German abbreviations", () => {
    const source = "Etwa z. B. Obst, d. h. Äpfel bzw. Birnen. Dann mehr.";
    expect(focusRange(source, 20, "sentence")).toEqual({ from: 0, to: 42 });
  });

  it("does not split after titles and numbers", () => {
    const source = "Dr. Meier sah Nr. 5 auf S. 3. Ende.";
    expect(focusRange(source, 1, "sentence")).toEqual({ from: 0, to: 30 });
  });
});
