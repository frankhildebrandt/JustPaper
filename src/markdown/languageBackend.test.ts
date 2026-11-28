import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { backendFor } from "./backendFor";
import {
  assetBaseField,
  featuresField,
  graphicField,
  languageField,
  setGraphicEffect,
  setLanguageEffect,
  showMarksField,
  typstFeaturesField,
  type PaperLanguage,
} from "./editorFields";
import { RevealTrace } from "./syntaxReveal";

function stateOf(doc: string, language: PaperLanguage = "markdown"): EditorState {
  const state = EditorState.create({
    doc,
    extensions: [
      showMarksField,
      featuresField,
      typstFeaturesField,
      assetBaseField,
      graphicField,
      languageField,
    ],
  });
  return state.update({
    effects: [setGraphicEffect.of(true), setLanguageEffect.of(language)],
  }).state;
}

describe("markdown backend", () => {
  it("makes hidden marks, heading prefixes and todo boxes atomic", () => {
    const state = stateOf("# Hi **x**\n- [ ] t");
    const { atomic } = backendFor(state).decorate(state, 0, new RevealTrace());
    expect(atomic).toEqual(
      expect.arrayContaining([
        { from: 0, to: 2 },
        { from: 13, to: 16 },
        { from: 5, to: 7 },
        { from: 8, to: 10 },
      ]),
    );
  });

  it("finds wiki and external links from the parse", () => {
    const state = stateOf("[[Note]] [a](https://a) `[b](https://b)`");
    const backend = backendFor(state);
    expect(backend.linkAt(state, 3)).toEqual({ kind: "wiki", target: "Note" });
    expect(backend.linkAt(state, 12)).toEqual({
      kind: "external",
      href: "https://a",
    });
    expect(backend.linkAt(state, 30)).toBeUndefined();
  });

  it("adds headings with # and toggles todos", () => {
    const state = stateOf("text\n- [ ] t");
    const backend = backendFor(state);
    expect(backend.headingKey).toBe("#");
    expect(backend.addHeading(state, 0)).toEqual({
      from: 0,
      to: 0,
      insert: "# ",
      caret: 2,
    });
    expect(backend.toggleTodo(state, 7)).toEqual({
      from: 8,
      to: 9,
      insert: "x",
    });
    expect(backend.headings(stateOf("# A\n## B"))).toEqual([
      { level: 1, from: 0 },
      { level: 2, from: 4 },
    ]);
  });
});

describe("typst backend", () => {
  it("uses = headings, has no todos and makes the prefix atomic", () => {
    const state = stateOf("= Title", "typst");
    const backend = backendFor(state);
    expect(backend.headingKey).toBe("=");
    expect(backend.toggleTodo(state, 0)).toBeUndefined();
    expect(backend.graphicBlocks(state)).toEqual([]);
    const { atomic } = backend.decorate(state, 7, new RevealTrace());
    expect(atomic).toContainEqual({ from: 0, to: 2 });
    expect(backend.headings(state)).toEqual([{ level: 1, from: 0 }]);
  });

  it("follows Typst autolinks", () => {
    const state = stateOf("see https://t.example now", "typst");
    expect(backendFor(state).linkAt(state, 6)).toEqual({
      kind: "external",
      href: "https://t.example",
    });
  });
});
