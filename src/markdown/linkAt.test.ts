import { describe, expect, it } from "vitest";
import { externalLinkAt, wikiLinkSpanAt } from "./linkAt";
import { parseMarkdown } from "./parse";

describe("externalLinkAt", () => {
  it("returns the http link whose range contains the offset", () => {
    const source = "see [docs](https://example.com) please";
    const blocks = parseMarkdown(source);
    expect(externalLinkAt(blocks, 6)?.href).toBe("https://example.com");
    expect(externalLinkAt(blocks, 0)).toBeUndefined();
  });

  it("finds links nested in emphasis, quotes, todos and table cells", () => {
    const source =
      "**[a](https://a)**\n\n> [b](https://b)\n\n- [ ] [c](https://c)\n\n|h|\n|-|\n|[d](https://d)|";
    const blocks = parseMarkdown(source);
    for (const href of ["https://a", "https://b", "https://c", "https://d"]) {
      const at = source.indexOf(href);
      expect(externalLinkAt(blocks, at)?.href).toBe(href);
    }
  });

  it("ignores link syntax inside code spans and fenced code", () => {
    const source = "`[a](https://a)`\n\n```\n[b](https://b)\n```";
    const blocks = parseMarkdown(source);
    expect(externalLinkAt(blocks, source.indexOf("https://a"))).toBeUndefined();
    expect(externalLinkAt(blocks, source.indexOf("https://b"))).toBeUndefined();
  });

  it("stays fast on long runs of unmatched openers", () => {
    const source = "[a".repeat(500_000);
    const started = performance.now();
    expect(externalLinkAt(parseMarkdown(source), 0)).toBeUndefined();
    expect(performance.now() - started).toBeLessThan(2000);
  });
});

describe("wikiLinkSpanAt", () => {
  it("returns the wiki link under the offset but not inside code", () => {
    const source = "go [[Note|alias]] or `[[Code]]`";
    const blocks = parseMarkdown(source);
    expect(wikiLinkSpanAt(blocks, 5)?.target).toBe("Note");
    expect(wikiLinkSpanAt(blocks, source.indexOf("Code"))).toBeUndefined();
  });
});
