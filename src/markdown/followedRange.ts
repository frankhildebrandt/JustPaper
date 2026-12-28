import type { ChangeDesc } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { SourceRange } from "../highlightRange";
import { wordsOf } from "../writing/words";

export type FollowedRange = {
  /** Where the text is now; undefined once it was changed itself, or an empty place was touched. */
  place: () => SourceRange | undefined;
  stop: () => void;
};

type Edits = (listener: (changes: ChangeDesc) => void) => () => void;

/** Follows the text at `range`, or an empty place, while the text around it changes. */
export function followRange(view: EditorView, range: SourceRange, onEdit: Edits): FollowedRange {
  if (range.from === range.to) {
    return followPlace(range.from, onEdit);
  }
  let { from, to } = range;
  const stop = onEdit((changes) => {
    from = changes.mapPos(from, 1);
    to = Math.max(from, changes.mapPos(to, -1));
  });
  const before = wordsAt(view, range);
  return {
    place: () => (from < to && wordsAt(view, { from, to }) === before ? { from, to } : undefined),
    stop,
  };
}

/** Follows an empty place until something is written or deleted right there. */
function followPlace(start: number, onEdit: Edits): FollowedRange {
  let at: number | undefined = start;
  const stop = onEdit((changes) => {
    at = at === undefined || changes.touchesRange(at) ? undefined : changes.mapPos(at);
  });
  return { place: () => (at === undefined ? undefined : { from: at, to: at }), stop };
}

/** The text at the range, up to the ends of its words, so "Nacht" differs from the one in "Nacht-Zug". */
function wordsAt({ state }: EditorView, { from, to }: SourceRange): string {
  const lineStart = state.doc.lineAt(from).from;
  const lines = state.sliceDoc(lineStart, state.doc.lineAt(to).to);
  const words = wordsOf(lines, lineStart).filter((word) => word.from < to && word.to > from);
  const start = Math.min(from, words[0]?.from ?? from);
  return `${from - start} ${state.sliceDoc(start, Math.max(to, words.at(-1)?.to ?? to))}`;
}
