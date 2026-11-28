import { ChangeSet, Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { DEFAULT_MARKDOWN_FEATURES } from "../features";
import { parseMarkdownDoc, type MarkdownParse } from "./parseDoc";

const SNIPPETS = [
  "**",
  "*",
  "`",
  "[[Note|a]]",
  "[l](https://x/(y))",
  "\n",
  "\n\n",
  "> ",
  "- [ ] ",
  "|a|b|\n|-|-|\n",
  "```\n",
  "---\n",
  "# ",
  "\\",
  "word ",
];

const START = [
  "---",
  "tags: [a]",
  "---",
  "# Title with **bold**",
  "",
  "Some *text* and `code` with [[Wiki]].",
  "",
  "> [!note] Callout",
  "> body",
  "",
  "| a | b |",
  "|---|---|",
  "| 1 | [[x|y]] |",
  "",
  "```ts",
  "let a = 1;",
  "```",
  "- [x] done",
  "- [ ] open",
].join("\n");

/**
 * Deterministic PRNG so failures are reproducible.
 */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function randomChange(doc: Text, next: () => number): ChangeSet {
  const from = Math.floor(next() * (doc.length + 1));
  const to = Math.min(doc.length, from + Math.floor(next() * 4));
  const insert = next() < 0.7 ? SNIPPETS[Math.floor(next() * SNIPPETS.length)] : "";
  return ChangeSet.of({ from, to, insert }, doc.length);
}

describe("parseMarkdownDoc", () => {
  it("parses incrementally to exactly the blocks of a fresh parse", () => {
    const next = random(0x5eed);
    let doc = Text.of(START.split("\n"));
    let parse: MarkdownParse = parseMarkdownDoc(doc, DEFAULT_MARKDOWN_FEATURES);
    for (let step = 0; step < 300; step += 1) {
      const changes = randomChange(doc, next);
      doc = changes.apply(doc);
      parse = parseMarkdownDoc(doc, DEFAULT_MARKDOWN_FEATURES, {
        parse,
        changes,
      });
      const fresh = parseMarkdownDoc(doc, DEFAULT_MARKDOWN_FEATURES);
      expect(parse.blocks, `step ${step}: ${JSON.stringify(doc.toString())}`).toEqual(
        fresh.blocks,
      );
    }
  });

  it("reports where the frontmatter ends", () => {
    const doc = Text.of(["---", "a: 1", "---", "text"]);
    expect(parseMarkdownDoc(doc, DEFAULT_MARKDOWN_FEATURES).frontmatterEnd).toBe(
      13,
    );
  });
});
