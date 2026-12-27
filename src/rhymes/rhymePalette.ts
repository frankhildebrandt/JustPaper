import type { PaperEditor } from "../markdown/editor";
import type { PaletteBinding, PaletteItem } from "../palette";
import { guessLanguage } from "../writing/language";
import { wordsOf } from "../writing/words";
import { findRhymes } from "./dictionaries";
import { RhymeKind } from "./rhymeKind";
import type { Rhyme } from "./rhymeSearch";
import { rhymeChange, rhymeTarget, type RhymeTarget } from "./rhymeTarget";

/** How much text around the caret tells the language. */
const CONTEXT = 600;
/** Longer phrases have no rhymes of their own. */
const MAX_WORDS = 4;

const KIND_LABELS: Record<RhymeKind, string | undefined> = {
  [RhymeKind.PureChain]: "mehrsilbig rein",
  [RhymeKind.Pure]: undefined,
  [RhymeKind.Chain]: "mehrsilbig",
  [RhymeKind.Rough]: "unrein",
  [RhymeKind.Vowels]: "Vokalreim",
  [RhymeKind.Identical]: "klingt gleich",
};

type RhymeEditor = Pick<
  PaperEditor,
  "change" | "getDocument" | "getProse" | "getSelection" | "headings" | "isReading" | "revealCaret" | "setCaretOffset"
>;

/** Offers rhymes for the words at hand and puts the picked one into the text. */
export function openRhymes(palette: PaletteBinding, editor: RhymeEditor, withCrude: boolean): void {
  if (editor.isReading()) {
    return;
  }
  const text = editor.getDocument();
  const headings = editor.headings().map(({ from }) => from);
  const target = rhymeTarget(editor.getProse(), editor.getSelection(), headings);
  const language = guessLanguage(text.slice(Math.max(0, target.from - CONTEXT), target.to + CONTEXT));
  const replaced = text.slice(target.from, target.to);
  palette.open({
    placeholder: "Wort oder Wörter, auf die es sich reimen soll",
    queries: target.queries,
    emptyText: "Keine Reime gefunden",
    load: async (query) => {
      const words = spokenWords(query);
      const rhymes = words.length === 0 ? [] : await findRhymes(words.slice(-MAX_WORDS), language, withCrude);
      return rhymes.map((rhyme) => rhymeItem(rhyme, replaced));
    },
    onPick: ({ id }) => {
      if (editor.getDocument() === text && !editor.isReading()) {
        insertRhyme(editor, text, target, id);
      }
    },
  });
}

/** "Night-time" is said like two words. */
function spokenWords(query: string): string[] {
  return wordsOf(query.normalize()).flatMap((word) => word.text.split("-"));
}

/** One row: the rhyme, its syllables, its kind, and what picking it does. */
function rhymeItem({ word, syllables, kind }: Rhyme, replaced: string): PaletteItem {
  const details = [
    syllables === 1 ? "1 Silbe" : `${syllables} Silben`,
    KIND_LABELS[kind],
    replaced === "" ? "am Cursor einfügen" : `ersetzt „${replaced}“`,
  ];
  return { id: word, title: word, detail: details.filter(Boolean).join(" · ") };
}

function insertRhyme(editor: RhymeEditor, text: string, target: RhymeTarget, rhyme: string): void {
  const { change, caret } = rhymeChange(text, target, rhyme);
  editor.change([change]);
  editor.setCaretOffset(caret);
  editor.revealCaret();
}
