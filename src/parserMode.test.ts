import { expect, it } from "vitest";
import { parserModeForPath } from "./parserMode";

it("preserves read-only, edit and plain-text preferences when opening another file type", () => {
  expect(parserModeForPath("book.TYP", "markdownView")).toBe("typstView");
  expect(parserModeForPath("chapter.md", "typstEdit")).toBe("markdownEdit");
  expect(parserModeForPath("book.typ", "plain")).toBe("plain");
  expect(parserModeForPath("draft.txt", "markdownView")).toBe("markdownView");
});
