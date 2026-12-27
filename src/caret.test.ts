import { expect, it } from "vitest";
import { linesPerPage, offsetAtLine } from "./caret";

it("finds the start of a line and clamps beyond both ends", () => {
  expect(offsetAtLine("a\nbb\nc", 3)).toBe(5);
  expect(offsetAtLine("a\nbb\nc", 0)).toBe(0);
  expect(offsetAtLine("a\nbb\nc", 9)).toBe(6);
});

it("moves at least one line per page and keeps one line of overlap", () => {
  expect(linesPerPage(100, 20)).toBe(4);
  expect(linesPerPage(10, 20)).toBe(1);
});
