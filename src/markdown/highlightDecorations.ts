import { StateField, type EditorState } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import { dimRanges } from "../highlightRange";
import { backendFor } from "./backendFor";
import {
  featuresField,
  highlightModeField,
  languageField,
  typstFeaturesField,
} from "./editorFields";
import { docSource } from "./parsedDoc";

const dimMark = Decoration.mark({ class: "highlight-dim" });

/**
 * Dims everything outside the paragraph, sentence or section at the caret.
 * Headline mode reads headings from the cached parse.
 */
export const highlightDecorations = StateField.define<DecorationSet>({
  create: dimDecorations,
  update(current, transaction) {
    const { state, startState } = transaction;
    const mode = state.field(highlightModeField);
    if (mode === "none") return Decoration.none;
    if (
      transaction.docChanged ||
      transaction.selection ||
      mode !== startState.field(highlightModeField) ||
      (mode === "headline" &&
        (state.field(languageField) !== startState.field(languageField) ||
          state.field(featuresField) !== startState.field(featuresField) ||
          state.field(typstFeaturesField) !==
            startState.field(typstFeaturesField)))
    ) {
      return dimDecorations(state);
    }
    return current;
  },
  provide: (field) => EditorView.decorations.from(field),
});

/** Dim marks for everything outside the focus range at the caret. */
function dimDecorations(state: EditorState): DecorationSet {
  const mode = state.field(highlightModeField);
  if (mode === "none") return Decoration.none;
  const ranges = dimRanges(
    docSource(state.doc),
    state.selection.main.head,
    mode,
    () => backendFor(state).headings(state),
  );
  return Decoration.set(
    ranges
      .filter((range) => range.to > range.from)
      .map((range) => dimMark.range(range.from, range.to)),
    true,
  );
}
