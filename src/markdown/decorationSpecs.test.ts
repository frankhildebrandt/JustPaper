import { expect, it } from "vitest";
import { decorationSpecs, type DecorationKind } from "./decorationSpecs";
import { parseMarkdown } from "./parse";
import { RevealTrace } from "./syntaxReveal";

function render(source: string, caret: number, graphic = true) {
  return decorationSpecs(parseMarkdown(source), {
    source,
    caret,
    graphic,
    showMarks: true,
    trace: new RevealTrace(),
  });
}

it("reveals only the enclosing markup and keeps a wiki alias styled in both modes", () => {
  const source = "Choose **a *word*** or [[Folder/Page|title]]";
  function ranges(caret: number, kind: DecorationKind) {
    return render(source, caret)
      .filter((spec) => spec.kind === kind)
      .map(({ from, to }) => source.slice(from, to));
  }
  expect(ranges(source.indexOf("word"), "mark")).toEqual(["**", "*", "*", "**"]);
  expect(ranges(0, "wiki")).toEqual(["title"]);
  expect(ranges(0, "hide")).toContain("Folder/Page|");
  expect(ranges(source.indexOf("title"), "hide")).not.toContain("Folder/Page|");
  expect(ranges(source.indexOf("title"), "wiki")).toEqual(["title"]);
});

it("keeps the task checkbox usable in source mode, and replaces only hidden images", () => {
  const source = "- [X] **more** ![photo](pic.png)";
  const raw = render(source, 0, false);
  expect(raw.some((s) => s.kind === "hide" || s.kind === "image-widget")).toBe(false);
  expect(raw).toContainEqual({ kind: "todo-widget", checked: true, from: 2, to: 5 });
  expect(raw).toContainEqual({ kind: "todo-done", from: 6, to: source.length });
  expect(render(source, 0)).toContainEqual(
    expect.objectContaining({
      kind: "image-widget",
      href: "pic.png",
      alt: "photo",
    }),
  );
  expect(render(source, source.indexOf("photo")).some((s) => s.kind === "image")).toBe(true);
});

it("expands a table or code block up to the newline without taking over the next line", () => {
  const source = "|h|\n|-|\n|**b**|\n~~~js\ncode\n~~~\n---\nend";
  const code = source.indexOf("~~~");
  const rule = source.indexOf("---");
  const kinds = (caret: number) => render(source, caret).map((s) => s.kind);
  expect(kinds(code - 1)).toEqual(expect.arrayContaining(["table-pipe", "strong", "code-widget"]));
  expect(kinds(code)).toEqual(expect.arrayContaining(["table-widget", "fence", "hr-widget"]));
  expect(kinds(rule - 1)).not.toContain("code-widget");
  expect(render(source, rule)).toContainEqual(
    expect.objectContaining({
      kind: "code-widget",
      from: code,
      to: rule,
      body: "code\n",
      language: "js",
    }),
  );
  expect(kinds(rule)).not.toContain("hr-widget");
});
