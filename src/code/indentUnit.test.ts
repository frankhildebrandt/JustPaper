import { expect, it } from "vitest";
import { detectIndentUnit } from "./indentUnit";

it("continues the indentation a file already uses", () => {
  expect(detectIndentUnit("a {\n    b\n}")).toBe("    ");
  expect(detectIndentUnit("a:\n\tb")).toBe("\t");
  expect(detectIndentUnit("flat")).toBe("  ");
});
