import { EditorState, RangeSet, type TransactionSpec } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import {
  assetBaseField,
  featuresField,
  graphicField,
  formattedField,
  kindField,
  pointerSelectingField,
  setGraphicEffect,
  setPointerSelecting,
  showMarksField,
  typstFeaturesField,
} from "./editorFields";
import { markdownBlocks, trackDocEdits } from "./parsedDoc";
import { syntaxDecorations } from "./syntaxDecorations";

const EXTENSIONS = [
  trackDocEdits(),
  showMarksField,
  pointerSelectingField,
  featuresField,
  typstFeaturesField,
  assetBaseField,
  graphicField,
  formattedField,
  kindField,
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
    doc: state.doc.toString(),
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
        const fresh = rebuilt(state, graphic);
        const expected = fresh.field(syntaxDecorations);
        const where = `step ${step}: ${JSON.stringify(state.doc.toString())} @${state.selection.main.head}`;
        if (state.doc !== fresh.doc) {
          expect(markdownBlocks(state.doc, state.field(featuresField)), where).toEqual(
            markdownBlocks(fresh.doc, fresh.field(featuresField)),
          );
        }
        expect(RangeSet.eq([actual.decorations], [expected.decorations]), where).toBe(true);
        expect(RangeSet.eq([actual.atomic], [expected.atomic]), where).toBe(true);
      }
    });
  }
});

it("defers revealing markup during a drag and catches up on pointer release", () => {
  const state = rebuilt(EditorState.create({ doc: "a **word**", extensions: EXTENSIONS }), true);
  const dragging = state.update({
    selection: { anchor: 0, head: 5 },
    effects: setPointerSelecting.of(true),
  }).state;
  const released = dragging.update({ effects: setPointerSelecting.of(false) }).state;
  const hidden = (s: EditorState) => s.field(syntaxDecorations).atomic.size;
  expect(hidden(state)).toBe(2);
  expect(hidden(dragging)).toBe(2);
  expect(hidden(released)).toBe(0);
});
