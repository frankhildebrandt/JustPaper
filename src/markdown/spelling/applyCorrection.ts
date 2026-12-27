import { isolateHistory } from "@codemirror/commands";
import { EditorSelection } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { SourceRange } from "../../highlightRange";
import { PICKED_SUGGESTION } from "../draftMode";

/**
 * Replaces a misspelled passage as one step of the undo history. The writer
 * picked it, so it also works in a draft. A caret or selection inside the
 * passage moves behind it, so the next key cannot delete the correction.
 */
export function applyCorrection(view: EditorView, { from, to }: SourceRange, correction: string): void {
  const { selection } = view.state;
  const changes = view.state.changes({ from, to, insert: correction });
  const ranges = selection.ranges.map((range) =>
    range.from >= from && range.to <= to
      ? EditorSelection.cursor(from + correction.length)
      : range.map(changes),
  );
  view.dispatch({
    changes,
    selection: EditorSelection.create(ranges, selection.mainIndex),
    annotations: isolateHistory.of("full"),
    userEvent: PICKED_SUGGESTION,
  });
}
