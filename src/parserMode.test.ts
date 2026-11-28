import { describe, expect, it } from "vitest";
import { parserModeForPath } from "./parserMode";

describe("parserModeForPath", () => {
  it("leaves Nur Text unchanged", () => {
    expect(parserModeForPath("/vault/Paper.typ", "plain")).toBe("plain");
  });

  it("switches markdown edit to typst edit for .typ", () => {
    expect(parserModeForPath("/vault/Paper.typ", "markdownEdit")).toBe(
      "typstEdit",
    );
  });

  it("keeps view when opening a typst file", () => {
    expect(parserModeForPath("/vault/Paper.typ", "markdownView")).toBe(
      "typstView",
    );
  });

  it("switches typst edit to markdown edit for .md", () => {
    expect(parserModeForPath("/vault/Hello.md", "typstEdit")).toBe(
      "markdownEdit",
    );
  });

  it("leaves the mode unchanged for .txt", () => {
    expect(parserModeForPath("/vault/notes.txt", "markdownEdit")).toBe(
      "markdownEdit",
    );
  });

  it("leaves the mode unchanged without a path", () => {
    expect(parserModeForPath(null, "typstEdit")).toBe("typstEdit");
  });
});
