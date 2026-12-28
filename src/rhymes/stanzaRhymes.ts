import { isFunctionWord } from "../writing/functionWords";
import { guessLanguage, otherLanguage } from "../writing/language";
import { wordsOf, type Word } from "../writing/words";
import { lexiconOf } from "./dictionaries";
import { rhymeGroups, type VerseWord } from "./rhymeGroups";
import { placesOf } from "./rhymeSearch";
import type { Lexicon } from "./sound";

/** A rhyming word within its stanza; words of the same `group` rhyme. */
export type RhymeMark = { from: number; to: number; group: number; isRough: boolean };

/** Finds the rhymes of each stanza; its lines are the lines of the text. */
export function findStanzaRhymes(stanzas: readonly string[]): Promise<RhymeMark[][]> {
  return Promise.all(stanzas.map(rhymesIn));
}

async function rhymesIn(stanza: string): Promise<RhymeMark[]> {
  const words = candidatesIn(stanza);
  const lexicons = await lexiconsFor(stanza, words);
  const verse = words.map((word) => ({ ...word, ...placesIn(lexicons, word.text) }));
  return rhymeGroups(verse).flatMap((group, index) =>
    group.map(({ word: { from, to }, isRough }) => ({ from, to, group: index, isRough })),
  );
}

/** The last word of each line, and every other one with a meaning; digits have no sound here. */
function candidatesIn(stanza: string): (Word & Pick<VerseWord, "line" | "endsLine">)[] {
  let offset = 0;
  return stanza.split("\n").flatMap((lineText, line) => {
    const words = wordsOf(lineText, offset);
    offset += lineText.length + 1;
    return words
      .map(({ text, from, to }, index) => ({
        text: text.normalize("NFC"),
        from,
        to,
        line,
        endsLine: index === words.length - 1,
      }))
      .filter(({ text, endsLine }) => !/\p{N}/u.test(text) && (endsLine || !isFunctionWord(text)));
  });
}

/** The language of the stanza, and the other one if a word is foreign to it. */
async function lexiconsFor(stanza: string, words: readonly Word[]): Promise<Lexicon[]> {
  const language = guessLanguage(stanza);
  const own = await lexiconOf(language);
  return words.every(({ text }) => own.has(text)) ? [own] : [own, await lexiconOf(otherLanguage(language))];
}

/** Words that nobody listed sound as the language of the stanza spells them. */
function placesIn([own, other]: Lexicon[], word: string): Pick<VerseWord, "own" | "other"> {
  const isElsewhere = other?.has(word) ?? false;
  return {
    own: isElsewhere && !own.has(word) ? [] : placesOf([word], own),
    other: isElsewhere ? placesOf([word], other) : [],
  };
}
