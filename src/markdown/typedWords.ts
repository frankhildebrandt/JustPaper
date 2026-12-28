import { Transaction, type Extension, type Text } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { wordsOf } from "../writing/words";
import { isRunningComposition } from "./draftMode";
import { kindField } from "./editorFields";

/**
 * Reports the words written by hand. What was written counts, even if it is
 * struck out later; only deleting at the caret, in either direction, takes
 * words back. Pasting, cutting, undo, suggestions, loading, and source files
 * change nothing.
 */
export function typedWords(report: (delta: number) => void): Extension {
  return EditorView.updateListener.of(({ transactions }) => {
    const delta = transactions.reduce((sum, tr) => sum + writtenWords(tr), 0);
    if (delta !== 0) {
      report(delta);
    }
  });
}

/**
 * Typing never costs words, not even over a selection. Deleting at the caret
 * takes back at most one word per key; more than that is striking out a line,
 * which costs nothing. A running composition rewrites its own provisional text, so it may
 * lower the count again.
 */
function writtenWords(tr: Transaction): number {
  if (!tr.docChanged || tr.state.field(kindField) === "code") {
    return 0;
  }
  if (isRunningComposition(tr)) {
    return wordDifference(tr);
  }
  if (isDeletingAtCaret(tr)) {
    const difference = wordDifference(tr);
    return difference < -1 ? 0 : difference;
  }
  return isTyping(tr) ? Math.max(0, wordDifference(tr)) : 0;
}

/** Letters and Enter; Enter is the plain "input" event, unless it continues a list. */
function isTyping(tr: Transaction): boolean {
  return tr.isUserEvent("input.type") || tr.annotation(Transaction.userEvent) === "input";
}

function isDeletingAtCaret(tr: Transaction): boolean {
  return (
    (tr.isUserEvent("delete.backward") || tr.isUserEvent("delete.forward")) &&
    tr.startState.selection.ranges.every((range) => range.empty)
  );
}

/** Compares the words at the changed places only, never the whole text. */
function wordDifference(tr: Transaction): number {
  const before = new Set<number>();
  const after = new Set<number>();
  tr.changes.iterChangedRanges((fromA, toA, fromB, toB) => {
    collectWords(tr.startState.doc, fromA, toA, before);
    collectWords(tr.newDoc, fromB, toB, after);
  });
  return after.size - before.size;
}

/** Adds the start of every word that touches `[from, to]` to `found`. */
function collectWords(doc: Text, from: number, to: number, found: Set<number>): void {
  const start = wordEdge(doc, from, -1);
  for (const word of wordsOf(doc.sliceString(start, wordEdge(doc, to, 1)), start)) {
    found.add(word.from);
  }
}

/** The nearest whitespace or line end from `pos` in the direction of `step`. */
function wordEdge(doc: Text, pos: number, step: 1 | -1): number {
  const line = doc.lineAt(pos);
  let column = pos - line.from;
  while (/\S/.test(line.text.charAt(step === 1 ? column : column - 1))) {
    column += step;
  }
  return line.from + column;
}
