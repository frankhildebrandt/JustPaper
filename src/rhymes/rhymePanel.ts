import type { SettingsBinding } from "../settings";
import { MAX_PHRASE } from "../wordHelp/phrase";
import { bindWordHelp, type WordEditor, type WordHelp, type WordTarget } from "../wordHelp/wordHelp";
import type { WordGroup, WordPanel } from "../wordPanel";
import { countSyllables } from "../writing/syllables";
import { wordsOf } from "../writing/words";
import type { findRhymes, FoundRhymes } from "./dictionaries";
import { RhymeKind } from "./rhymeKind";
import { rhymeTarget } from "./rhymeTarget";

/** From this length on, rhymes over several syllables are worth more than pure ones. */
const LONG_WORD = 3;

const PURE = { title: "Rein", kinds: [RhymeKind.Pure] };
const CHAINS = { title: "Mehrsilbig", kinds: [RhymeKind.PureChain, RhymeKind.Chain] };
const LOOSE = [
  { title: "Unrein", kinds: [RhymeKind.Rough] },
  { title: "Vokalreime", kinds: [RhymeKind.Vowels] },
];

/** Offers rhymes for the words at hand, or for the last one of the line above. */
export function bindRhymes(
  editor: WordEditor,
  panel: WordPanel,
  settings: Pick<SettingsBinding, "get">,
  find: typeof findRhymes,
): WordHelp {
  return bindWordHelp(editor, panel, settings, {
    title: "Reime auf",
    target: targetIn,
    load: async (query, language, withCrude) => {
      const spoken = spokenWords(query).slice(-MAX_PHRASE);
      const groups = spoken.length === 0 ? [] : grouped(await find(spoken, language, withCrude), spoken);
      return { groups, note: groups.length === 0 ? "Keine Reime gefunden" : "" };
    },
  });
}

function targetIn(editor: WordEditor): WordTarget {
  const headings = editor.headings().map(({ from }) => from);
  return rhymeTarget(editor.getDocument(), editor.getProse(), editor.getSelection(), headings);
}

/** "Night-time" is said like two words. */
function spokenWords(query: string): string[] {
  return wordsOf(query.normalize()).flatMap((word) => word.text.split("-"));
}

function grouped({ language, rhymes }: FoundRhymes, words: readonly string[]): WordGroup[] {
  const isLong = words.length > 1 || countSyllables(words[0], language) >= LONG_WORD;
  return [...(isLong ? [CHAINS, PURE] : [PURE, CHAINS]), ...LOOSE]
    .map(({ title, kinds }) => ({
      title,
      words: rhymes.filter(({ kind }) => kinds.includes(kind)).map(({ word, syllables }) => ({
        text: word,
        hint: syllables === 1 ? "1 Silbe" : `${syllables} Silben`,
      })),
    }))
    .filter(({ words }) => words.length > 0);
}
