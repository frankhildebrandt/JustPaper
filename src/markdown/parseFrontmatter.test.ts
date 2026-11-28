import { Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { frontmatterEndOf, parseFrontmatter } from "./parseFrontmatter";

describe("parseFrontmatter", () => {
  it("parses a YAML fence at the start of the document", () => {
    const source = "---\ntitle: Hi\n---\n\n# Title";
    expect(parseFrontmatter(source, 0)).toEqual({
      from: 0,
      to: 18,
      next: 18,
    });
  });

  it("rejects a fence that is not at offset zero", () => {
    expect(parseFrontmatter("\n---\nx\n---\n", 1)).toBeUndefined();
  });

  it("rejects an unclosed opening fence", () => {
    expect(parseFrontmatter("---\ntitle: Hi\n", 0)).toBeUndefined();
  });

  it("rejects a first line that is not a fence", () => {
    expect(parseFrontmatter("# Title\n---\n", 0)).toBeUndefined();
  });
});

describe("frontmatterEndOf", () => {
  const doc = (source: string) => Text.of(source.split("\n"));

  it("returns the offset after the closing fence and its newline", () => {
    expect(frontmatterEndOf(doc("---\ntitle: Hi\n---\n\n# Title"))).toBe(18);
    expect(frontmatterEndOf(doc("---\n---"))).toBe(7);
  });

  it("rejects unclosed or missing fences", () => {
    expect(frontmatterEndOf(doc("---\ntitle: Hi\n"))).toBeUndefined();
    expect(frontmatterEndOf(doc("# Title\n---\n"))).toBeUndefined();
    expect(frontmatterEndOf(doc(""))).toBeUndefined();
  });
});
