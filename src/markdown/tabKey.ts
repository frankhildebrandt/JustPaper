import { indentLess, indentMore } from "@codemirror/commands";
import { indentUnit } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";
import type { KeyBinding } from "@codemirror/view";
import { kindField } from "./editorFields";
import { listMarker } from "./listContinuation";

/** Whether Tab should move whole lines: a selection, or a Markdown list item. */
function movesLines(state: EditorState): boolean {
  const { main } = state.selection;
  return (
    !main.empty ||
    (state.field(kindField) === "markdown" && listMarker(state.doc.lineAt(main.head).text) !== "")
  );
}

/**
 * Tab indents selected lines and list items, and inserts one indentation step
 * at the caret everywhere else. Shift-Tab takes a step back.
 */
export const tabKey: KeyBinding = {
  key: "Tab",
  run: (view) => {
    const { state } = view;
    if (state.readOnly) {
      return false;
    }
    if (movesLines(state)) {
      return indentMore(view);
    }
    view.dispatch(state.replaceSelection(state.facet(indentUnit)), {
      scrollIntoView: true,
      userEvent: "input",
    });
    return true;
  },
  shift: indentLess,
};
