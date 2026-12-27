import { EditorState } from "@codemirror/state";
import { expect, it, vi } from "vitest";
import { backendFor } from "./backendFor";
import {
  assetBaseField,
  graphicField,
  formattedField,
  kindField,
  setGraphicEffect,
  setKindEffect,
  showMarksField,
} from "./editorFields";
import type { DocumentKind } from "../documentKind";
import { markdownParse, trackDocEdits } from "./parsedDoc";
import { proseLines } from "./proseLines";
import { RevealTrace } from "./syntaxReveal";

function stateOf(doc: string, language: DocumentKind = "markdown"): EditorState {
  const state = EditorState.create({
    doc,
    extensions: [
      trackDocEdits(),
      showMarksField,
      assetBaseField,
      graphicField,
      kindField,
      formattedField,
    ],
  });
  return state.update({
    effects: [setGraphicEffect.of(true), setKindEffect.of(language)],
  }).state;
}

function atomicAt(state: EditorState, caret: number) {
  return backendFor(state)
    .regions(state)
    .flatMap((region) => region.decorate(caret, new RevealTrace()).atomic);
}

it("makes hidden marks, heading prefixes and todo boxes atomic", () => {
  const state = stateOf("# Hi **x**\n- [ ] t");
  expect(atomicAt(stateOf("= Title", "typst"), 7)).toContainEqual({ from: 0, to: 2 });
  expect(atomicAt(state, 0)).toEqual(
    expect.arrayContaining([
      { from: 0, to: 2 },
      { from: 13, to: 16 },
      { from: 5, to: 7 },
      { from: 8, to: 10 },
    ]),
  );
});

it("reuses untouched regions across consecutive edits and invalidates them on feature changes", () => {
  const doc = "# Title\n\n" + "A **formatted** paragraph.\n\n".repeat(2000);
  const state = stateOf(doc);
  const backend = backendFor(state);
  const count = backend.regions(state).length;
  const from = doc.indexOf("formatted", doc.length / 2);
  const typed = state.update({ changes: { from, insert: "well " } }).state;
  const edited = typed.update({ changes: { from: 0, insert: "#" } }).state;
  const regions = backend.regions(edited);
  expect(regions).toHaveLength(count);
  expect(regions.filter((region) => region.fresh).map((region) => region.from)).toEqual([
    0,
    doc.lastIndexOf("A **", from) + 1,
  ]);
  expect(backend.headings(edited)).toEqual([{ from: 0, level: 2 }]);
});

it("follows an include only when it is active Typst syntax", () => {
  const doc = '// #include "skip.typ"\n#include "layout.typ"';
  const state = stateOf(doc, "typst");
  const backend = backendFor(state);
  const pos = doc.indexOf("layout");
  expect(backend.linkAt(state, doc.indexOf("skip"))).toBeUndefined();
  expect(backend.linkAt(state, pos)).toEqual({ kind: "include", path: "layout.typ" });
});

it("resolves nested links in formatted content while ignoring raw code", () => {
  const doc = [
    "---",
    "tag: title",
    "---",
    "[[Page|alias]] `[ignored](https://raw)`",
    "",
    "**[a](https://a)**",
    "",
    "> [b](https://b)",
    "",
    "- [ ] [c](https://c)",
    "",
    "|h|",
    "|-|",
    "|[d](https://d)|",
    "",
    "~~~",
    "[e](https://e)",
    "~~~",
  ].join("\n");
  const state = stateOf(doc);
  const backend = backendFor(state);
  expect(backend.linkAt(state, doc.indexOf("[["))).toEqual({ kind: "wiki", target: "Page" });
  for (const href of ["https://a", "https://b", "https://c", "https://d"]) {
    expect(backend.linkAt(state, doc.indexOf(href))).toEqual({ kind: "external", href });
  }
  expect(backend.linkAt(state, doc.indexOf("https://raw"))).toBeUndefined();
  expect(backend.linkAt(state, doc.indexOf("https://e"))).toBeUndefined();
  const typst = stateOf("#text[https://nested.example]", "typst");
  expect(backendFor(typst).linkAt(typst, 10)).toEqual({
    kind: "external",
    href: "https://nested.example",
  });
});

it("respects Markdown fence boundaries and leaves Backspace at line start to CodeMirror", () => {
  const open = stateOf("~~~\n");
  const closed = stateOf("~~~\ncode\n~~~\n");
  const backend = backendFor(open);
  expect(backend.addHeading(open, open.doc.length)).toBeUndefined();
  expect(backend.addHeading(closed, closed.doc.length)).toBeUndefined();
  expect(backend.removeHeading(stateOf("intro\n## Title"), 6)).toBeUndefined();
});

it("reads only the blocks around the visible lines of a long document", () => {
  const state = stateOf("> [!note] Ein Zitat\n\n".repeat(500));
  const { regions } = markdownParse(state.doc);
  const reads = regions.map((region) => vi.spyOn(region, "blocks", "get"));
  const { from, to } = regions[250];
  expect(proseLines(state, from, to)).toEqual([{ from, to }]);
  expect(backendFor(state).inlineMarkup(state, { from, to })).not.toEqual([]);
  expect(reads.flatMap((read, index) => (read.mock.calls.length > 0 ? [index] : []))).toEqual([250]);
});
