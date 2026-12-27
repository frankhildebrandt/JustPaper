import type { EditorState } from "@codemirror/state";
import type { SourceRange } from "../highlightRange";
import { backendFor } from "./backendFor";

/** The non-empty lines between `from` and `to` outside code, tables, and frontmatter. */
export function proseLines(state: EditorState, from: number, to: number): SourceRange[] {
  const range = { from: state.doc.lineAt(from).from, to: state.doc.lineAt(to).to };
  const skipped = backendFor(state).nonProse(state, range);
  const lines: SourceRange[] = [];
  for (let pos = from; pos <= to; ) {
    const line = state.doc.lineAt(pos);
    const inside = skipped.some((block) => line.from < block.to && line.to >= block.from);
    if (!inside && line.text.trim() !== "") {
      lines.push({ from: line.from, to: line.to });
    }
    pos = line.to + 1;
  }
  return lines;
}
