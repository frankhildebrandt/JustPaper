import { expect, it } from "vitest";
import { RevealTrace } from "../markdown/syntaxReveal";
import { typstDecorationSpecs } from "./decorationSpecs";
import { parseTypst } from "./parse";

function render(source: string, caret?: number) {
  return typstDecorationSpecs(parseTypst(source), {
    source,
    caret: caret ?? 0,
    showMarks: caret !== undefined,
    trace: new RevealTrace(),
    projectRoot: "/vault",
  });
}

it("replaces abbreviations and soft breaks independently as the caret moves", () => {
  const source = "a---b \\\nc";
  expect(render(source)).toMatchObject([
    { kind: "glyph-widget", glyph: "—" },
    { kind: "linebreak-widget" },
  ]);
  expect(render(source, 2).map((s) => s.kind)).toEqual([
    "mark",
    "linebreak-widget",
  ]);
  expect(render(source, source.indexOf("\\")).map((s) => s.kind)).toEqual([
    "glyph-widget",
    "mark",
  ]);
});

it("keeps text styling inside a hash expression and resolves project-relative image widgets", () => {
  const source = '#text(weight: "bold")[Title]\n#image("/art/a.png")';
  const specs = render(source);
  const title = specs.find((s) => s.kind === "strong")!;
  expect(source.slice(title.from, title.to)).toBe("Title");
  expect(specs).toContainEqual(
    expect.objectContaining({ kind: "image-widget", href: "/vault/art/a.png" }),
  );
  expect(
    render(source, source.indexOf("image")).some(
      (s) => s.kind === "image-widget",
    ),
  ).toBe(false);
});
