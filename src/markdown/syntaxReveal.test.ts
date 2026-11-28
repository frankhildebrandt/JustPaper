import { describe, expect, it } from "vitest";
import {
  atomicRangesOf,
  caretReveals,
  caretWithin,
  RevealTrace,
} from "./syntaxReveal";

describe("RevealTrace", () => {
  it("agrees for carets that answer every recorded question alike", () => {
    const trace = new RevealTrace();
    trace.within(5, 4, 10);
    trace.within(5, 12, 20);
    expect(trace.agrees(5, 9)).toBe(true);
    expect(trace.agrees(5, 11)).toBe(false);
    expect(trace.agrees(13, 20)).toBe(true);
    expect(trace.agrees(21, 0)).toBe(true);
  });
});

describe("caretReveals", () => {
  it("hides in View, shows without a caret, and follows the caret in Edit", () => {
    expect(caretReveals({ showMarks: false, caret: 3 }, 0, 9)).toBe(false);
    expect(caretReveals({ showMarks: true }, 0, 9)).toBe(true);
    expect(caretReveals({ showMarks: true, caret: 9 }, 0, 9)).toBe(true);
    expect(caretReveals({ showMarks: true, caret: 10 }, 0, 9)).toBe(false);
  });

  it("records caret questions only when a caret decides the answer", () => {
    const trace = new RevealTrace();
    caretReveals({ showMarks: false, caret: 3, trace }, 0, 9);
    caretReveals({ showMarks: true, trace }, 0, 9);
    expect(trace.agrees(3, 100)).toBe(true);
    caretWithin({ caret: 3, trace }, 0, 9);
    expect(trace.agrees(3, 100)).toBe(false);
  });
});

describe("atomicRangesOf", () => {
  it("keeps fixed ranges and non-empty specs of atomic kinds", () => {
    const specs = [
      { kind: "hide", from: 0, to: 2 },
      { kind: "mark", from: 2, to: 4 },
      { kind: "hide", from: 5, to: 5 },
    ];
    expect(
      atomicRangesOf(specs, new Set(["hide"]), [{ from: 7, to: 9 }]),
    ).toEqual([
      { from: 7, to: 9 },
      { from: 0, to: 2 },
    ]);
  });
});
