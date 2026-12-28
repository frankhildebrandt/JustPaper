import type { EditorState } from "@codemirror/state";
import type { SourceRange } from "../highlightRange";
import { proseLines } from "./proseLines";
import { proseText } from "./proseText";
import { verses } from "./writingAids";

/** Names a part of a song: "[Hook]", "**[Strophe 2]**". */
const PART_NAME = /^[\s*_]*\[[^\]]*\][\s*_:]*$/;

/** Two or more lines of verse in a row; `text` has blanks in place of markup. */
export type Stanza = { from: number; text: string };

/** The whole stanzas that `range` touches. A heading or the name of a part ends a stanza. */
export function stanzasAround(state: EditorState, range: SourceRange): Stanza[] {
  const around = { from: stanzaEdge(state, range.from, -1), to: stanzaEdge(state, range.to, 1) };
  const source = proseText(state, around);
  const lines = verses(state, proseLines(state, around.from, around.to)).filter(
    ({ from, to }) => !PART_NAME.test(source.slice(from, to)),
  );
  return joined(lines)
    .map(({ from, to }) => ({ from, text: source.slice(from, to) }))
    .filter(({ text }) => text.includes("\n"));
}

/** The start or end of the last line before an empty one, from `pos` in the direction of `step`. */
function stanzaEdge({ doc }: EditorState, pos: number, step: 1 | -1): number {
  let { number } = doc.lineAt(pos);
  while (number + step >= 1 && number + step <= doc.lines && doc.line(number + step).text.trim() !== "") {
    number += step;
  }
  const line = doc.line(number);
  return step === 1 ? line.to : line.from;
}

/** Joins lines that directly follow each other. */
function joined(lines: readonly SourceRange[]): SourceRange[] {
  const blocks: SourceRange[] = [];
  for (const { from, to } of lines) {
    const last = blocks.at(-1);
    if (last?.to === from - 1) {
      last.to = to;
    } else {
      blocks.push({ from, to });
    }
  }
  return blocks;
}
