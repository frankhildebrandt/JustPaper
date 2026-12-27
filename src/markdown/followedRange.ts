import type { ChangeDesc } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { SourceRange } from "../highlightRange";

export type FollowedRange = {
  /** Where the text is now; undefined once it was changed itself or was empty from the start. */
  place: () => SourceRange | undefined;
  stop: () => void;
};

type Edits = (listener: (changes: ChangeDesc) => void) => () => void;

/** Follows the text at `range` while the text around it changes. */
export function followRange(view: EditorView, range: SourceRange, onEdit: Edits): FollowedRange {
  let { from, to } = range;
  const stop = onEdit((changes) => {
    from = changes.mapPos(from, 1);
    to = Math.max(from, changes.mapPos(to, -1));
  });
  const before = withEdges(view, range);
  return {
    place: () => (from < to && withEdges(view, { from, to }) === before ? { from, to } : undefined),
    stop,
  };
}

/** The text at the range, and whether letters touch it, as in "Nacht" that became "Nachts". */
function withEdges({ state }: EditorView, { from, to }: SourceRange): string {
  const letterInFront = /[\p{L}\p{M}\p{N}]$/u.test(state.sliceDoc(Math.max(0, from - 2), from));
  const letterBehind = /^[\p{L}\p{M}\p{N}]/u.test(state.sliceDoc(to, to + 2));
  return `${letterInFront}|${state.sliceDoc(from, to)}|${letterBehind}`;
}
