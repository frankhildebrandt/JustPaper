import { Prec, type EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap, type KeyBinding } from "@codemirror/view";
import { backendFor } from "./backendFor";
import type { TextEdit } from "./languageBackend";

type EditAt = (state: EditorState, pos: number) => TextEdit | undefined;

/**
 * Heading keys: the language's heading mark adds a level at the line
 * start, Backspace in the prefix removes one.
 */
export function headingKeymap(): Extension {
  const addWith = (key: string): KeyBinding => ({
    key,
    run: (view) => {
      const backend = backendFor(view.state);
      return backend.headingKey === key && applyHeadingEdit(view, backend.addHeading);
    },
  });
  return Prec.high(
    keymap.of([
      addWith("#"),
      addWith("="),
      {
        key: "Backspace",
        run: (view) => applyHeadingEdit(view, backendFor(view.state).removeHeading, "delete.backward"),
      },
    ]),
  );
}

/**
 * Mod-Enter flips the task box on the caret line (editable documents only).
 */
export const toggleTodoKey: KeyBinding = {
  key: "Mod-Enter",
  run: (view) => toggleTodoAt(view, view.state.selection.main.head),
};

/** Keyboard and checkbox clicks use the same parsed task and read-only check. */
export function toggleTodoAt(view: EditorView, pos: number): boolean {
  const { state } = view;
  if (state.readOnly) return false;
  const toggle = backendFor(state).toggleTodo(state, pos);
  if (!toggle) return false;
  view.dispatch({ changes: toggle });
  return true;
}

/**
 * Applies a heading edit at an empty selection in an editable view.
 * `userEvent` tells the editor that a key deleted the mark.
 */
function applyHeadingEdit(view: EditorView, editAt: EditAt, userEvent?: string): boolean {
  const selection = view.state.selection.main;
  if (!view.state.facet(EditorView.editable) || !selection.empty) {
    return false;
  }
  const edit = editAt(view.state, selection.head);
  if (!edit) {
    return false;
  }
  view.dispatch({
    changes: { from: edit.from, to: edit.to, insert: edit.insert },
    selection: edit.caret === undefined ? undefined : { anchor: edit.caret },
    userEvent,
  });
  return true;
}
