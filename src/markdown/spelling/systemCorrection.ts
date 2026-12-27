import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { applyCorrection } from "./applyCorrection";

/**
 * Applies a correction of the system's spelling check to the word it is meant
 * for, wherever the selection is.
 */
export function systemCorrection(): Extension {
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
      applyCorrection(view, { from, to }, insert);
      return true;
    },
  });
}
