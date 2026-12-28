import type { KeyBinding } from "@codemirror/view";
import { kindField } from "./editorFields";
import type { TextEdit } from "./languageBackend";

const LIST_PREFIX = /^(\s*)(?:([-*+])|(\d+)([.)]))(\s+)(\[[ xX]\]\s+)?/;
const QUOTE_PREFIX = /^\s*(?:>\s?)+/;

/** The marker a list line starts with, as in "1) " or "- [x] "; empty for any other line. */
export function listMarker(line: string): string {
  return LIST_PREFIX.exec(line)?.[0] ?? "";
}

/**
 * Returns the edit for Enter at `column` of a list or quote line: the next
 * item continues the marker, and an empty item ends the list.
 */
export function continueList(line: string, column: number): Omit<TextEdit, "caret"> | undefined {
  const marker = nextMarker(line);
  if (marker === undefined || column < marker.length) {
    return undefined;
  }
  return line.slice(marker.length).trim() === ""
    ? { from: 0, to: line.length, insert: "" }
    : { from: column, to: column, insert: `\n${marker.next}` };
}

/** The marker of `line` and the one that follows it on the next line. */
function nextMarker(line: string): { length: number; next: string } | undefined {
  const list = LIST_PREFIX.exec(line);
  if (list) {
    const [prefix, indent, bullet, number, delimiter, gap, task] = list;
    const mark = bullet ?? `${Number(number) + 1}${delimiter}`;
    return { length: prefix.length, next: `${indent}${mark}${gap}${task ? "[ ] " : ""}` };
  }
  const quote = QUOTE_PREFIX.exec(line)?.[0];
  return quote === undefined ? undefined : { length: quote.length, next: quote };
}

/**
 * Enter continues Markdown lists, tasks, and quotes. Its own user event tells
 * the marker apart from what the writer typed.
 */
export const continueListKey: KeyBinding = {
  key: "Enter",
  run: (view) => {
    const { state } = view;
    const { head, empty } = state.selection.main;
    if (!empty || state.readOnly || state.field(kindField) !== "markdown") {
      return false;
    }
    const line = state.doc.lineAt(head);
    const edit = continueList(line.text, head - line.from);
    if (edit === undefined) {
      return false;
    }
    const from = line.from + edit.from;
    view.dispatch({
      changes: { from, to: line.from + edit.to, insert: edit.insert },
      selection: { anchor: from + edit.insert.length },
      scrollIntoView: true,
      userEvent: "input.list",
    });
    return true;
  },
};
