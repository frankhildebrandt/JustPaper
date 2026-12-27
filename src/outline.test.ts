import { expect, it } from "vitest";
import { outlineItems } from "./outline";

it("indents chapters by level and counts the words of their subsections", () => {
  const text = "## Eins\nzwei drei\n### Szene\nvier\n## Ende\n";
  const headings = [
    { from: 0, level: 2 },
    { from: text.indexOf("###"), level: 3 },
    { from: text.indexOf("## Ende"), level: 2 },
  ];
  expect(outlineItems(text, headings).map(({ title, detail }) => [title, detail])).toEqual([
    ["Eins", "4 Wörter"],
    ["\u2003Szene", "1 Wort"],
    ["Ende", "0 Wörter"],
  ]);
  expect(outlineItems("ohne", [])).toEqual([]);
});
