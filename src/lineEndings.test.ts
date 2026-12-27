import { expect, it } from "vitest";
import { detectLineEnding, toLf, withLineEnding } from "./lineEndings";

it("normalizes pasted line endings without doubling carriage returns on save", () => {
  const original = "a\r\nb\rc\nd\r\n";
  const normalized = toLf(original);
  expect(normalized).toBe("a\nb\nc\nd\n");
  expect(withLineEnding(normalized, detectLineEnding(original))).toBe(
    "a\r\nb\r\nc\r\nd\r\n",
  );
});
