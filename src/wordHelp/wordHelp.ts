import type { SourceRange } from "../highlightRange";
import type { PaperEditor } from "../markdown/editor";
import type { SettingsBinding } from "../settings";
import type { WordPanel, WordResults } from "../wordPanel";
import { guessLanguage, type Language } from "../writing/language";
import { wordChange } from "./wordChange";

/** How much text around the caret tells the language. */
const CONTEXT = 600;

export type WordEditor = Pick<
  PaperEditor,
  | "change" | "follow" | "getDocument" | "getProse" | "getSelection" | "headings" | "isReading" | "onChange"
  | "onSurfaceChange" | "revealCaret"
>;

/**
 * What to look up, the likeliest first, and the range a picked word goes to. At
 * the start of a sentence, a capital tells nothing about the first query.
 */
export type WordTarget = SourceRange & { queries: readonly string[]; startsSentence?: boolean };

export type WordHelper = {
  title: string;
  target: (editor: WordEditor) => WordTarget;
  load: (query: string, language: Language, withCrude: boolean, target: WordTarget) => Promise<WordResults>;
  /** Fits a picked word into the place it goes to. */
  fit?: (word: string, editor: WordEditor, place: SourceRange) => string;
};

export type WordHelp = { open: () => void; close: () => void };

/**
 * Offers other words for the ones at hand below the text. A picked one replaces
 * them wherever they are by then, or goes to the caret if they were changed or
 * the target was empty.
 */
export function bindWordHelp(
  editor: WordEditor,
  panel: WordPanel,
  settings: Pick<SettingsBinding, "get">,
  { title, target: findTarget, load, fit = (word) => word }: WordHelper,
): WordHelp {
  const open = (): void => {
    if (editor.isReading()) {
      return;
    }
    const target = findTarget(editor);
    const language = guessLanguage(editor.getDocument().slice(Math.max(0, target.from - CONTEXT), target.to + CONTEXT));
    const words = editor.follow(target);
    const showEffect = (): void => {
      const place = words.place();
      const replaced = place && editor.getDocument().slice(place.from, place.to);
      panel.showEffect(replaced ? `ersetzt „${replaced}“` : "am Cursor einfügen");
    };
    const stops = [words.stop, editor.onChange(showEffect), editor.onSurfaceChange(closeForReading)];

    panel.open({
      title,
      queries: target.queries,
      load: (query) => load(query, language, settings.get().crudeWords, target),
      onPick: (word) => {
        const place = words.place() ?? caretOf(editor);
        insertWord(editor, place, fit(word, editor, place));
      },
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

function caretOf(editor: WordEditor): SourceRange {
  const { to } = editor.getSelection();
  return { from: to, to };
}

function insertWord(editor: WordEditor, place: SourceRange, word: string): void {
  const { change, caret } = wordChange(editor.getDocument(), place, word);
  editor.change([change], caret);
  editor.revealCaret();
}
