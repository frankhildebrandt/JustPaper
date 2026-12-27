import { EditorSelection, Transaction, type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";

/** Marks text the writer picked: a suggestion of the AI or the spelling check, or another word. */
export const PICKED_SUGGESTION = "input.suggestion";

const REVISIONS = ["delete", "undo", "redo", "move", "input.replace"];

/**
 * Returns what a draft without deleting makes of `tr`. Revisions leave the
 * text alone, and typing or pasting over a selection writes behind it.
 * Everything else passes: loading a document, picked suggestions, and input
 * methods that swap their own provisional text while no selection exists.
 */
export function keepDraft(tr: Transaction): Transaction {
  if (!removesText(tr)) {
    return tr;
  }
  if (isRevision(tr)) {
    return tr.startState.update({});
  }
  return replacesSelection(tr) ? writeBehind(tr) : tr;
}

/**
 * Starts a composition behind the selection instead of inside it, because
 * correcting its text later would interrupt the input method.
 */
export function draftInput(isDrafting: () => boolean): Extension {
  return EditorView.domEventHandlers({
    compositionstart: (_event, view) => {
      if (isDrafting() && !view.state.selection.main.empty) {
        view.dispatch({ selection: { anchor: view.state.selection.main.to } });
      }
      return false;
    },
  });
}

function removesText(tr: Transaction): boolean {
  let removes = false;
  tr.changes.iterChangedRanges((fromA, toA) => {
    removes ||= toA > fromA;
  });
  return removes;
}

/**
 * Whether `tr` takes text away or moves it. Outdenting removes indentation
 * only, and the browser reports its own deletions as typing nothing.
 */
function isRevision(tr: Transaction): boolean {
  if (tr.isUserEvent("delete.dedent")) {
    return false;
  }
  return REVISIONS.some((event) => tr.isUserEvent(event)) || deletesByTyping(tr);
}

function deletesByTyping(tr: Transaction): boolean {
  return tr.isUserEvent("input.type") && !tr.isUserEvent("input.type.compose") && !insertsText(tr);
}

function insertsText(tr: Transaction): boolean {
  let inserts = false;
  tr.changes.iterChangedRanges((_fromA, _toA, fromB, toB) => {
    inserts ||= toB > fromB;
  });
  return inserts;
}

/** Whether an input method goes on with text it has already put in. */
export function isRunningComposition(tr: Transaction): boolean {
  return tr.isUserEvent("input.type.compose") && !tr.isUserEvent("input.type.compose.start");
}

/**
 * Whether typing or pasting takes the place of the selection. A composition
 * that has started may select its own provisional text and is left alone.
 */
function replacesSelection(tr: Transaction): boolean {
  return (
    tr.isUserEvent("input") &&
    !tr.isUserEvent(PICKED_SUGGESTION) &&
    !isRunningComposition(tr) &&
    tr.startState.selection.ranges.some((range) => !range.empty)
  );
}

/** Keeps every text `tr` would replace, adjacent ones too, and puts the new text behind each. */
function writeBehind(tr: Transaction): Transaction {
  const state = tr.startState;
  const insertions: { from: number; insert: string }[] = [];
  tr.changes.iterChanges((_fromA, toA, _fromB, _toB, inserted) => {
    insertions.push({ from: toA, insert: inserted.sliceString(0, undefined, state.lineBreak) });
  }, true);
  const changes = state.changes(insertions);
  const carets = insertions.map(({ from }) => EditorSelection.cursor(changes.mapPos(from, 1)));
  return state.update({
    changes,
    selection: EditorSelection.create(carets),
    scrollIntoView: true,
    userEvent: tr.annotation(Transaction.userEvent),
  });
}
