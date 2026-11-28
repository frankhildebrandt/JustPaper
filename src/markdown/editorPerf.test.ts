import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import {
  assetBaseField,
  featuresField,
  graphicField,
  languageField,
  pointerSelectingField,
  setGraphicEffect,
  showMarksField,
  typstFeaturesField,
} from "./editorFields";
import { trackDocEdits } from "./parsedDoc";
import { syntaxDecorations } from "./syntaxDecorations";

const SECTION = [
  "# Heading with **bold** and *em*",
  "",
  "A paragraph with `code`, a [link](https://example.com) and [[Wiki|alias]].",
  "Second line with ***both*** and more words to fill the paragraph up.",
  "",
  "- [ ] open task with *em*",
  "- [x] done task",
  "",
  "> [!note] Callout title",
  "> body line with **strong**",
  "",
  "| a | b |",
  "|---|---|",
  "| [[x|y]] | `c` |",
  "",
  "```ts",
  "const x = 1;",
  "```",
  "",
  "---",
  "",
].join("\n");

function documentOf(size: number): string {
  return SECTION.repeat(Math.ceil(size / SECTION.length));
}

function graphicEditor(doc: string, caret: number): EditorState {
  return EditorState.create({
    doc,
    selection: { anchor: caret },
    extensions: [
      trackDocEdits(),
      showMarksField,
      pointerSelectingField,
      featuresField,
      typstFeaturesField,
      assetBaseField,
      graphicField,
      languageField,
      syntaxDecorations,
    ],
  }).update({ effects: setGraphicEffect.of(true) }).state;
}

function elapsed(run: () => void): number {
  const started = performance.now();
  run();
  return performance.now() - started;
}

/** Average time per keystroke when typing `count` characters at `at`. */
function typingTime(state: EditorState, at: number, count: number): number {
  let current = state;
  const total = elapsed(() => {
    for (let index = 0; index < count; index += 1) {
      current = current.update({
        changes: { from: at + index, insert: "x" },
        selection: { anchor: at + index + 1 },
      }).state;
      current.field(syntaxDecorations);
    }
  });
  return total / count;
}

describe("editor performance on a 500 KB document", () => {
  it("parses and decorates the whole document within a generous bound", () => {
    const doc = documentOf(500_000);
    expect(elapsed(() => graphicEditor(doc, 0))).toBeLessThan(2000);
  });

  it("keeps typing in the middle far cheaper than a full rebuild", () => {
    const doc = documentOf(500_000);
    const middle = doc.indexOf("Second line", doc.length / 2);
    const state = graphicEditor(doc, middle);
    const full = elapsed(() => graphicEditor(doc, middle));
    const keystroke = typingTime(state, middle, 20);
    expect(keystroke).toBeLessThan(150);
    expect(keystroke).toBeLessThan(full);
  });

  it("scales about linearly with the document size", () => {
    const small = documentOf(125_000);
    const large = documentOf(500_000);
    graphicEditor(small, 0);
    const smallTime = elapsed(() => graphicEditor(small, 0));
    const largeTime = elapsed(() => graphicEditor(large, 0));
    expect(largeTime).toBeLessThan(smallTime * 10);
  });
});
