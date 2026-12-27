import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { PICKED_SUGGESTION } from "./draftMode";

/**
 * Applies a correction of the system's spelling check to the word it is meant
 * for, wherever the selection is, and marks it as a picked suggestion.
 */
export function spellingCorrection(): Extension {
  return EditorView.domEventHandlers({
    beforeinput: (event, view) => {
      if (event.inputType !== "insertReplacementText" || view.state.readOnly) {
        return false;
      }
      const insert = event.dataTransfer?.getData("text/plain") || event.data;
      const target = event.getTargetRanges().at(0);
      if (!insert || target === undefined) {
        return false;
      }
      const from = view.posAtDOM(target.startContainer, target.startOffset);
      const to = view.posAtDOM(target.endContainer, target.endOffset);
      view.dispatch({ changes: { from, to, insert }, userEvent: PICKED_SUGGESTION });
      return true;
    },
  });
}
