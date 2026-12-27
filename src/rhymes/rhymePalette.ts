import type { PaperEditor } from "../markdown/editor";
import type { PaletteBinding, PaletteItem } from "../palette";
import { guessLanguage } from "../writing/language";
import { wordsOf } from "../writing/words";
import { findRhymes } from "./dictionaries";
import type { Rhyme } from "./rhymeSearch";
import { rhymeChange, rhymeTarget, type RhymeTarget } from "./rhymeTarget";

/** How much text around the caret tells the language. */
const CONTEXT = 600;

type RhymeEditor = Pick<
  PaperEditor,
  "change" | "getDocument" | "getSelection" | "headings" | "isReading" | "revealCaret" | "setCaretOffset"
>;

/** Offers rhymes for the word at hand and puts the picked one into the text. */
export function openRhymes(palette: PaletteBinding, editor: RhymeEditor, withCrude: boolean): void {
  if (editor.isReading()) {
    return;
  }
  const text = editor.getDocument();
  const target = targetIn(editor);
  const language = guessLanguage(text.slice(Math.max(0, target.from - CONTEXT), target.to + CONTEXT));
  palette.open({
    placeholder: "Wort, auf das es sich reimen soll",
    query: target.word,
    emptyText: "Keine Reime gefunden",
    load: async (query) => {
      const word = wordsOf(query).at(-1)?.text;
      return word === undefined ? [] : (await findRhymes(word, language, withCrude)).map((rhyme) => rhymeItem(rhyme, target));
    },
    onPick: ({ id }) => insertRhyme(editor, id),
  });
}

function targetIn(editor: RhymeEditor): RhymeTarget {
  const headings = editor.headings().map(({ from }) => from);
  return rhymeTarget(editor.getDocument(), editor.getSelection(), headings);
}

/** One row: the rhyme, its syllables, and what picking it does. */
function rhymeItem({ word, syllables, isPure }: Rhyme, target: RhymeTarget): PaletteItem {
  const details = [
    syllables === 1 ? "1 Silbe" : `${syllables} Silben`,
    ...(isPure ? [] : ["unrein"]),
    target.from === target.to ? "am Cursor einfügen" : `ersetzt „${target.word}“`,
  ];
  return { id: word, title: word, detail: details.join(" · ") };
}

function insertRhyme(editor: RhymeEditor, rhyme: string): void {
  const change = rhymeChange(editor.getDocument(), targetIn(editor), rhyme);
  editor.change([change]);
  editor.setCaretOffset(change.from + change.insert.length);
  editor.revealCaret();
}
