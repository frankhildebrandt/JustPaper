import { history } from "@codemirror/commands";
import type { Compartment } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { docSource } from "./parsedDoc";

/**
 * A refresh of identical text preserves selection and undo. A new file needs
 * a fresh history even if its text happens to be the same. Removing and
 * reinstalling the compartment prevents undo from splicing files together.
 */
export function loadDocument(
  view: EditorView,
  text: string,
  caret?: number,
  resetHistory?: Compartment,
): void {
  const { doc } = view.state;
  const identical = doc.length === text.length && docSource(doc) === text;
  if (identical && caret === undefined && !resetHistory) return;
  view.dispatch({
    changes: identical ? undefined : { from: 0, to: doc.length, insert: text },
    selection:
      caret === undefined
        ? undefined
        : { anchor: Math.min(Math.max(caret, 0), text.length) },
    effects: resetHistory?.reconfigure([]),
  });
  if (resetHistory) {
    view.dispatch({ effects: resetHistory.reconfigure(history()) });
  }
}
