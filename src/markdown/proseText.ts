import type { EditorState } from "@codemirror/state";
import type { SourceRange } from "../highlightRange";
import { backendFor } from "./backendFor";
import { docSource } from "./parsedDoc";

/**
 * The document with blanks for everything around `range` that is not written to
 * be read: code, tables, frontmatter, addresses, and commands. The text outside
 * of `range` and all positions stay the same.
 */
export function proseText(
  state: EditorState,
  range: SourceRange = { from: 0, to: state.doc.length },
): string {
  const source = docSource(state.doc);
  const { nonProse, inlineMarkup } = backendFor(state);
  const skipped = [...nonProse(state, range), ...inlineMarkup(state, range)].sort((a, b) => a.from - b.from);
  let text = "";
  for (const { from, to } of skipped) {
    text += source.slice(text.length, from);
    text += source.slice(text.length, to).replace(/[^\n]/g, " ");
  }
  return text + source.slice(text.length);
}
