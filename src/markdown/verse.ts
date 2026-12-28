import { EditorState } from "@codemirror/state";
import type { DocumentKind } from "../documentKind";
import { guessLanguage } from "../writing/language";
import { formattedField, kindField } from "./editorFields";
import { proseLines } from "./proseLines";
import { proseText } from "./proseText";
import { stanzasAround, type Stanza } from "./stanzas";
import { syllablesIn } from "./writingAids";

export type Verse = {
  stanzas: Stanza[];
  /** The syllables of each line that has a count, by the start of the line. */
  syllables: ReadonlyMap<number, number>;
};

/** Reads a text that is in no editor the way the editor reads its own. */
export function readVerse(text: string, kind: DocumentKind): Verse {
  const state = EditorState.create({ doc: text, extensions: [kindField.init(() => kind), formattedField] });
  const range = { from: 0, to: text.length };
  const prose = proseText(state);
  const counts = syllablesIn(state, prose, proseLines(state, range.from, range.to), guessLanguage(prose));
  return {
    stanzas: stanzasAround(state, range),
    syllables: new Map(counts.map(({ from, count }) => [from, count])),
  };
}
