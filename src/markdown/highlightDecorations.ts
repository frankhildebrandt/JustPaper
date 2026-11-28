import { StateField, type EditorState } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import { dimRanges } from "../highlightRange";
import { backendFor } from "./backendFor";
import { highlightModeField, setHighlightModeEffect } from "./editorFields";
import { docSource } from "./parsedDoc";

const dimMark = Decoration.mark({ class: "highlight-dim" });

/**
 * Dims everything outside the paragraph, sentence or section at the caret.
 * Headline mode reads headings from the cached parse.
 */
export const highlightDecorations = StateField.define<DecorationSet>({
  create: (state) => dimDecorations(state),
  update(current, transaction) {
    if (
      transaction.docChanged ||
      transaction.selection ||
      transaction.effects.some((effect) => effect.is(setHighlightModeEffect))
    ) {
      return dimDecorations(transaction.state);
    }
    return current.map(transaction.changes);
  },
  provide: (field) => EditorView.decorations.from(field),
});

/** Dim marks for everything outside the focus range at the caret. */
function dimDecorations(state: EditorState): DecorationSet {
  const ranges = dimRanges(
    docSource(state.doc),
    state.selection.main.head,
    state.field(highlightModeField),
    () => backendFor(state).headings(state),
  );
  return Decoration.set(
    ranges
      .filter((range) => range.to > range.from)
      .map((range) => dimMark.range(range.from, range.to)),
    true,
  );
}
