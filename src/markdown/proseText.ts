import type { EditorState } from "@codemirror/state";
import { backendFor } from "./backendFor";
import { docSource } from "./parsedDoc";

/**
 * The document with blanks for everything that is not written to be read: code,
 * tables, frontmatter, addresses, and commands. All positions stay the same.
 */
export function proseText(state: EditorState): string {
  const source = docSource(state.doc);
  const all = { from: 0, to: source.length };
  const { nonProse, inlineMarkup } = backendFor(state);
  const skipped = [...nonProse(state, all), ...inlineMarkup(state, all)].sort((a, b) => a.from - b.from);
  let text = "";
  for (const { from, to } of skipped) {
    text += source.slice(text.length, from);
    text += source.slice(text.length, to).replace(/[^\n]/g, " ");
  }
  return text + source.slice(text.length);
}
