import { invertedEffects } from "@codemirror/commands";
import {
  StateEffect,
  StateField,
  Transaction,
  type ChangeSet,
  type EditorState,
  type Extension,
  type Text,
} from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import type { SourceRange } from "../highlightRange";
import { localDay } from "../writing/dailyWords";
import { wordsOf } from "../writing/words";
import { kindField } from "./editorFields";

/** Text typed by hand, and the day it was typed on. */
type TypedRange = SourceRange & { day: string };

const HANDWORK = ["input.type", "delete", "undo", "redo"];

/** Marks text as typed again when undo or redo brings it back. */
const restoreTyped = StateEffect.define<TypedRange>({
  map: ({ from, to, day }, changes) => ({ from: changes.mapPos(from, 1), to: changes.mapPos(to, -1), day }),
});

/** The ranges typed by hand today since the document was loaded, in order and joined. */
const typedField = StateField.define<readonly TypedRange[]>({
  create: () => [],
  update: (typed, tr) =>
    tr.docChanged
      ? joined([...surviving(typed, tr.changes), ...typedBy(tr), ...restoredBy(tr)].filter(isFrom(dayOf(tr))))
      : typed,
});

/**
 * Reports how many words handwork added or removed. A word counts while every
 * letter of it was typed by hand today in this window. Deleting anything else,
 * such as pasted, suggested, or older text, therefore costs nothing. Cutting
 * and moving change nothing either, because the words usually return elsewhere.
 */
export function typedWords(report: (delta: number) => void): Extension {
  return [
    typedField,
    invertedEffects.of((tr) => (isHandwork(tr) ? removedBy(tr).map((range) => restoreTyped.of(range)) : [])),
    EditorView.updateListener.of(({ transactions }) => {
      const delta = transactions.reduce((sum, tr) => sum + typedWordsDelta(tr), 0);
      if (delta !== 0) {
        report(delta);
      }
    }),
  ];
}

/** Compares the typed words at the changed places only, never the whole text. */
function typedWordsDelta(tr: Transaction): number {
  if (!tr.docChanged || !isHandwork(tr) || tr.state.field(kindField) === "code") {
    return 0;
  }
  const day = dayOf(tr);
  const before = new Set<number>();
  const after = new Set<number>();
  tr.changes.iterChangedRanges((fromA, toA, fromB, toB) => {
    collectTypedWords(tr.startState, fromA, toA, day, before);
    collectTypedWords(tr.state, fromB, toB, day, after);
  });
  return after.size - before.size;
}

/** Typing, Enter, deleting, and their undo; not pasting, cutting, moving, or loading. */
function isHandwork(tr: Transaction): boolean {
  return (
    tr.annotation(Transaction.userEvent) === "input" ||
    (HANDWORK.some((event) => tr.isUserEvent(event)) && !tr.isUserEvent("delete.cut"))
  );
}

/** Adds the start of every typed word that touches `[from, to]` to `found`. */
function collectTypedWords(state: EditorState, from: number, to: number, day: string, found: Set<number>): void {
  const start = wordEdge(state.doc, from, -1);
  const typed = state.field(typedField).filter(isFrom(day));
  for (const word of wordsOf(state.sliceDoc(start, wordEdge(state.doc, to, 1)), start)) {
    if (typed.some((range) => range.from <= word.from && word.to <= range.to)) {
      found.add(word.from);
    }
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

/**
 * Follows typed ranges through the unchanged stretches of the text. What was
 * inserted between them by other means splits a range.
 */
function surviving(typed: readonly TypedRange[], changes: ChangeSet): TypedRange[] {
  const kept: TypedRange[] = [];
  changes.iterGaps((fromA, fromB, length) => {
    for (const range of overlaps(typed, fromA, fromA + length)) {
      kept.push({ ...range, from: range.from - fromA + fromB, to: range.to - fromA + fromB });
    }
  });
  return kept;
}

function typedBy(tr: Transaction): TypedRange[] {
  const ranges: TypedRange[] = [];
  if (tr.isUserEvent("input.type")) {
    tr.changes.iterChangedRanges((_fromA, _toA, from, to) => ranges.push({ from, to, day: dayOf(tr) }));
  }
  return ranges;
}

function restoredBy(tr: Transaction): TypedRange[] {
  return tr.effects.flatMap((effect) => (effect.is(restoreTyped) ? [effect.value] : []));
}

function removedBy(tr: Transaction): TypedRange[] {
  const removed: TypedRange[] = [];
  tr.changes.iterChangedRanges((from, to) => {
    removed.push(...overlaps(tr.startState.field(typedField), from, to));
  });
  return removed;
}

/** The parts of `ranges` inside `[from, to]`. */
function overlaps(ranges: readonly TypedRange[], from: number, to: number): TypedRange[] {
  return ranges
    .map((range) => ({ ...range, from: Math.max(range.from, from), to: Math.min(range.to, to) }))
    .filter((range) => range.from < range.to);
}

/** Sorts ranges and joins those that touch, so a typed word stays one range. */
function joined(ranges: TypedRange[]): TypedRange[] {
  const result: TypedRange[] = [];
  for (const range of ranges.sort((a, b) => a.from - b.from)) {
    const last = result.at(-1);
    if (last !== undefined && range.from <= last.to) {
      last.to = Math.max(last.to, range.to);
    } else if (range.from < range.to) {
      result.push({ ...range });
    }
  }
  return result;
}

function isFrom(day: string): (range: TypedRange) => boolean {
  return (range) => range.day === day;
}

function dayOf(tr: Transaction): string {
  return localDay(tr.annotation(Transaction.time) ?? Date.now());
}
