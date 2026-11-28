import { EditorState, RangeSet, type TransactionSpec } from "@codemirror/state";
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

const EXTENSIONS = [
  trackDocEdits(),
  showMarksField,
  pointerSelectingField,
  featuresField,
  typstFeaturesField,
  assetBaseField,
  graphicField,
  languageField,
  syntaxDecorations,
];

const SNIPPETS = [
  "**",
  "*",
  "`",
  "x",
  " ",
  "[[Note|a]]",
  "[l](https://x)",
  "![i](p.png)",
  "\n",
  "\n\n",
  "> ",
  "> [!tip] T\n",
  "- [ ] ",
  "|a|b|\n|-|-|\n",
  "```\n",
  "---\n",
  "# ",
  "\\",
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
  "---",
  "- [x] done",
  "- [ ] open ![i](p.png)",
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

function randomStep(state: EditorState, next: () => number): TransactionSpec {
  const length = state.doc.length;
  const at = Math.floor(next() * (length + 1));
  if (next() < 0.4) {
    return { selection: { anchor: at } };
  }
  const to = Math.min(length, at + Math.floor(next() * 4));
  const insert = next() < 0.75 ? SNIPPETS[Math.floor(next() * SNIPPETS.length)] : "";
  return {
    changes: { from: at, to, insert },
    selection: { anchor: at + insert.length },
  };
}

function rebuilt(state: EditorState, graphic: boolean): EditorState {
  return EditorState.create({
    doc: state.doc,
    selection: state.selection,
    extensions: EXTENSIONS,
  }).update({ effects: setGraphicEffect.of(graphic) }).state;
}

describe("syntaxDecorations", () => {
  for (const graphic of [true, false]) {
    it(`updates regions exactly like a full rebuild (graphic ${graphic})`, () => {
      const next = random(graphic ? 0xd0c5 : 0x5eed);
      let state = rebuilt(EditorState.create({ doc: START, extensions: EXTENSIONS }), graphic);
      for (let step = 0; step < 400; step += 1) {
        state = state.update(randomStep(state, next)).state;
        const actual = state.field(syntaxDecorations);
        const expected = rebuilt(state, graphic).field(syntaxDecorations);
        const where = `step ${step}: ${JSON.stringify(state.doc.toString())} @${state.selection.main.head}`;
        expect(RangeSet.eq([actual.decorations], [expected.decorations]), where).toBe(true);
        expect(RangeSet.eq([actual.atomic], [expected.atomic]), where).toBe(true);
      }
    });
  }
});
