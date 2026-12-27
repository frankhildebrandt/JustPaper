import type { SettingsBinding } from "../settings";
import { phraseAt } from "../wordHelp/phrase";
import { bindWordHelp, type WordEditor, type WordHelp, type WordTarget } from "../wordHelp/wordHelp";
import type { WordGroup, WordPanel, WordResults } from "../wordPanel";
import { wordsOf } from "../writing/words";
import { foldWord, type Entry } from "./meanings";
import { sentenceCase } from "./sentenceCase";
import type { findSynonyms } from "./thesaurus";

/** Offers synonyms for the word at the caret or the selected ones, by meaning. */
export function bindSynonyms(
  editor: WordEditor,
  panel: WordPanel,
  settings: Pick<SettingsBinding, "get">,
  find: typeof findSynonyms,
): WordHelp {
  return bindWordHelp(editor, panel, settings, {
    title: "Synonyme für",
    target: targetIn,
    load: async (query, language, withCrude) => {
      const phrase = wordsOf(query.normalize()).map(({ text }) => text).join(" ");
      return phrase === "" ? { groups: [], note: "" } : resultsOf(phrase, await find(phrase, language, withCrude));
    },
    fit: (word, editor, place) => sentenceCase(word, editor.getDocument(), editor.getProse(), place),
  });
}

function targetIn(editor: WordEditor): WordTarget {
  const selection = editor.getSelection();
  const words = phraseAt(editor.getDocument(), editor.getProse(), selection);
  const phrase = words.map(({ text }) => text).join(" ").normalize();
  return {
    from: words[0]?.from ?? selection.to,
    to: words.at(-1)?.to ?? selection.to,
    queries: phrase === "" ? [] : [phrase],
  };
}

/** Tells the base forms unless it is just the word itself, and heads the meanings with them if there are several. */
function resultsOf(query: string, entries: readonly Entry[]): WordResults {
  if (entries.length === 0) {
    return { groups: [], note: "Keine Synonyme gefunden" };
  }
  const words = entries.map(({ word }) => `„${word}“`);
  const isItself = entries.length === 1 && foldWord(entries[0].word) === foldWord(query);
  return {
    groups: entries.flatMap((entry) => groupsOf(entry, entries.length > 1)),
    note: isItself ? "" : `Gesucht unter ${new Intl.ListFormat("de").format(words)}`,
  };
}

function groupsOf({ word, meanings }: Entry, isOneOfMany: boolean): WordGroup[] {
  return meanings.map(({ terms }, index) => ({
    title: isOneOfMany && index === 0 ? word : `${word}, Bedeutung ${index + 1}`,
    isQuiet: !isOneOfMany || index > 0,
    words: terms.map(({ text, note }) => ({ text, label: note })),
  }));
}
