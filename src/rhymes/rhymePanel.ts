import type { PaperEditor } from "../markdown/editor";
import type { SettingsBinding } from "../settings";
import type { WordGroup, WordPanel } from "../wordPanel";
import { guessLanguage } from "../writing/language";
import { countSyllables } from "../writing/syllables";
import { wordsOf } from "../writing/words";
import { findRhymes } from "./dictionaries";
import { RhymeKind } from "./rhymeKind";
import type { Rhyme } from "./rhymeSearch";
import { rhymeChange, rhymeTarget } from "./rhymeTarget";

/** How much text around the caret tells the language. */
const CONTEXT = 600;
/** Longer phrases have no rhymes of their own. */
const MAX_WORDS = 4;
/** From this length on, rhymes over several syllables are worth more than pure ones. */
const LONG_WORD = 3;

const PURE = { title: "Rein", kinds: [RhymeKind.Pure] };
const CHAINS = { title: "Mehrsilbig", kinds: [RhymeKind.PureChain, RhymeKind.Chain] };
const LOOSE = [
  { title: "Unrein", kinds: [RhymeKind.Rough] },
  { title: "Vokalreime", kinds: [RhymeKind.Vowels] },
];

type RhymeEditor = Pick<
  PaperEditor,
  | "change" | "follow" | "getDocument" | "getProse" | "getSelection" | "headings" | "isReading" | "onChange"
  | "onSurfaceChange" | "revealCaret" | "setCaretOffset"
>;

export type RhymeHelp = { open: () => void; close: () => void };

/**
 * Offers rhymes for the words at hand below the text. A picked one replaces
 * them wherever they are by then, or goes to the caret if they were changed or
 * came from another line.
 */
export function bindRhymes(editor: RhymeEditor, panel: WordPanel, settings: Pick<SettingsBinding, "get">): RhymeHelp {
  const open = (): void => {
    if (editor.isReading()) {
      return;
    }
    const text = editor.getDocument();
    const target = rhymeTarget(editor.getProse(), editor.getSelection(), headingStarts(editor));
    const language = guessLanguage(text.slice(Math.max(0, target.from - CONTEXT), target.to + CONTEXT));
    const { crudeRhymes } = settings.get();
    const words = editor.follow(target);
    const showEffect = (): void => {
      const place = words.place();
      const replaced = place && editor.getDocument().slice(place.from, place.to);
      panel.showEffect(replaced ? `ersetzt „${replaced}“` : "am Cursor einfügen");
    };
    const stops = [words.stop, editor.onChange(showEffect), editor.onSurfaceChange(closeForReading)];

    panel.open({
      title: "Reime auf",
      queries: target.queries,
      emptyText: "Keine Reime gefunden",
      load: async (query) => {
        const spoken = spokenWords(query).slice(-MAX_WORDS);
        const isLong = spoken.length > 1 || countSyllables(query, language) >= LONG_WORD;
        return spoken.length === 0 ? [] : grouped(await findRhymes(spoken, language, crudeRhymes), isLong);
      },
      onPick: (rhyme) => insertRhyme(editor, words.place() ?? caretOf(editor), rhyme),
      onLeave: () => stops.forEach((stop) => stop()),
    });
    showEffect();
  };

  const closeForReading = (): void => {
    if (editor.isReading()) {
      panel.close();
    }
  };

  return { open, close: panel.close };
}

function headingStarts(editor: RhymeEditor): number[] {
  return editor.headings().map(({ from }) => from);
}

function caretOf(editor: RhymeEditor): { from: number; to: number } {
  const { to } = editor.getSelection();
  return { from: to, to };
}

/** "Night-time" is said like two words. */
function spokenWords(query: string): string[] {
  return wordsOf(query.normalize()).flatMap((word) => word.text.split("-"));
}

function grouped(rhymes: readonly Rhyme[], isLong: boolean): WordGroup[] {
  return [...(isLong ? [CHAINS, PURE] : [PURE, CHAINS]), ...LOOSE]
    .map(({ title, kinds }) => ({
      title,
      words: rhymes.filter(({ kind }) => kinds.includes(kind)).map(({ word, syllables }) => ({
        text: word,
        note: syllables === 1 ? "1 Silbe" : `${syllables} Silben`,
      })),
    }))
    .filter(({ words }) => words.length > 0);
}

function insertRhyme(editor: RhymeEditor, place: { from: number; to: number }, rhyme: string): void {
  const { change, caret } = rhymeChange(editor.getDocument(), place, rhyme);
  editor.change([change]);
  editor.setCaretOffset(caret);
  editor.revealCaret();
}
