import { expect, it } from "vitest";
import type { TextChange } from "../markdown/editor";
import { footnoteChanges } from "./footnote";

const source = { title: "Turm [offiziell]", url: "https://a.org/x_(y)", quote: "" };

function apply(document: string, changes: TextChange[]): string {
  return [...changes]
    .reverse()
    .reduce((text, { from, to = from, insert }) => text.slice(0, from) + insert + text.slice(to), document);
}

it("numbers Markdown footnotes and lists them at the end", () => {
  const once = apply("Der Turm. Mehr.", footnoteChanges("markdown", "Der Turm. Mehr.", 9, source));
  expect(once).toBe("Der Turm.[^1] Mehr.\n\n[^1]: [Turm offiziell](https://a.org/x_%28y%29)\n");
  const twice = apply(once, footnoteChanges("markdown", once, once.indexOf("\n"), source));
  expect(twice).toContain("Mehr.[^2]\n\n[^1]: ");
  expect(twice.endsWith("%29)\n[^2]: [Turm offiziell](https://a.org/x_%28y%29)\n")).toBe(true);
});

it("uses the footnotes of Typst and a plain reference elsewhere", () => {
  expect(footnoteChanges("typst", "Turm", 4, source)[0].insert).toBe(
    '#footnote[#link("https://a.org/x_(y)")[Turm \\[offiziell\\]]]',
  );
  expect(footnoteChanges("text", "Turm", 4, source)[0].insert).toBe(" (Turm [offiziell], https://a.org/x_(y))");
});
