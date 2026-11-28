import { describe, expect, it } from "vitest";
import { bracketPairs } from "./bracketPairs";

describe("bracketPairs", () => {
  it("pairs nested brackets from the inside out", () => {
    expect([...bracketPairs("[a [b] c]")]).toEqual([
      [3, 5],
      [0, 8],
    ]);
  });

  it("ignores escaped brackets and brackets inside code spans", () => {
    expect([...bracketPairs("[a \\] b]")]).toEqual([[0, 7]]);
    expect([...bracketPairs("[a `]` b]")]).toEqual([[0, 8]]);
    expect([...bracketPairs("[a `` ` ] `` b]")]).toEqual([[0, 14]]);
  });

  it("treats an unclosed backtick run as literal text", () => {
    expect([...bracketPairs("[a ` b]")]).toEqual([[0, 6]]);
  });

  it("leaves unbalanced openers out", () => {
    expect([...bracketPairs("[[a]")]).toEqual([[1, 3]]);
    expect(bracketPairs("[a".repeat(10_000)).size).toBe(0);
  });
});
