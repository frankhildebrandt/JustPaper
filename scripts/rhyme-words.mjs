/**
 * Builds the word lists of the rhyme help in src/rhymes/data from their public
 * sources, most frequent words first. The raw files stay in the given folder.
 *
 *   node scripts/rhyme-words.mjs <empty folder for the downloads>
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { runnerImport } from "vite";
import { ipaTails } from "./rhyme-words-ipa.mjs";
import { isCrude, isSlur } from "./rhyme-words-rude.mjs";

const GITHUB = "https://raw.githubusercontent.com";
const SOURCES = {
  "de-words.txt": `${GITHUB}/enz/german-wordlist/1071d87d9535b57b80ec076c699f2578a28ee9dc/words`,
  "de-ipa.txt": `${GITHUB}/open-dict-data/ipa-dict/972cd67dd5f96bc5660e28070cde26e3928abcd7/data/de.txt`,
  "cmudict.dict": `${GITHUB}/cmusphinx/cmudict/74790861f652b15e4ac49015a90074ad62a27690/cmudict.dict`,
  "de-frequency.txt": `${GITHUB}/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/de/de_full.txt`,
  "en-frequency.txt": `${GITHUB}/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/en/en_full.txt`,
  "de-sentences.tsv.bz2": "https://downloads.tatoeba.org/exports/per_language/deu/deu_sentences.tsv.bz2",
  "enable2k.zip": `${GITHUB}/en-wl/wordlist/rel-2020.12.07/other/enable2k.zip`,
};
const MIN_COUNT = { de: 30, en: 40 };
/** How much rarer the second of "Liebe" and "liebe" may be before it drops out. */
const MIN_CASE_SHARE = 0.1;
/** The frequency list takes "don't" apart, so contractions and "I" get this place in the ranking. */
const CONTRACTIONS_RANK = 1000;
const CONTRACTIONS = [
  /^(?:i|[a-z]+n't)$/,
  /^(?:i|you|s?he|it|we|they|that|there|who|what|how|where|could|might|must|should|would)'(?:ll|re|ve|d|m)$/,
  /^(?:s?he|it|that|there|here|who|what|how|where|let)'s$/,
];
const DATA = resolve(import.meta.dirname, "../src/rhymes/data");

/** One character per sound of CMUdict; vowels are the upper-case letters. */
const LETTER_OF_SOUND = {
  AA: "A", AE: "E", AH: "U", AO: "O", AW: "W", AY: "I", EH: "H", ER: "R", EY: "Y", IH: "J", IY: "Q",
  OW: "X", OY: "V", UH: "K", UW: "Z",
  B: "b", CH: "c", D: "d", DH: "x", F: "f", G: "g", HH: "h", JH: "j", K: "k", L: "l", M: "m", N: "n",
  NG: "q", P: "p", R: "r", S: "s", SH: "a", T: "t", TH: "o", V: "v", W: "w", Y: "y", Z: "z", ZH: "e",
};

const folder = process.argv[2];
if (!folder) {
  throw new Error("Usage: node scripts/rhyme-words.mjs <folder for the downloads>");
}
mkdirSync(folder, { recursive: true });
await Promise.all(Object.entries(SOURCES).map(([name, url]) => download(name, url)));
writeList("de", await withoutForeignSounds(germanWords()));
writeList("en", englishWords());

async function download(name, url) {
  const path = join(folder, name);
  if (existsSync(path)) {
    return;
  }
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url}: ${response.status}`);
  }
  writeFileSync(path, Buffer.from(await response.arrayBuffer()));
}

/** Writes one word per line, with "!" in front of the crude ones. */
function writeList(language, lines) {
  const marked = lines.map((line) => (isCrude(line.split(" ")[0], language) ? `!${line}` : line));
  writeFileSync(join(DATA, `${language}.txt`), `${marked.join("\n")}\n`);
  console.log(`${language}: ${lines.length} words`);
}

function linesOf(name) {
  return readFileSync(join(folder, name), "utf8").split(/\r?\n/).filter(Boolean);
}

/** The lower-case words of a language that occur often enough, most frequent first. */
function frequentWords(language) {
  return linesOf(`${language}-frequency.txt`)
    .map((line) => line.split(" "))
    .filter(([, count]) => Number(count) >= MIN_COUNT[language])
    .map(([word]) => word);
}

/** Every spelling in the list of word games, so names and abbreviations drop out. */
function germanWords() {
  const spellings = Map.groupBy(linesOf("de-words.txt"), (word) => word.toLowerCase());
  const counts = spellingCounts();
  return frequentWords("de")
    .flatMap((word) => usualSpellings(spellings.get(word) ?? [], counts))
    .filter((word) => !isSlur(word, "de"));
}

/**
 * Drops words such as "Refrain" that do not sound the way German is spelled:
 * the app would offer them for the wrong rhymes. Without phonetic script for a
 * word, one that English knows too counts as foreign.
 */
async function withoutForeignSounds(words) {
  const { module } = await runnerImport(resolve(import.meta.dirname, "../src/rhymes/german.ts"));
  const { pronounce } = module.germanLexicon(words.join("\n"));
  const tails = ipaTails(linesOf("de-ipa.txt"));
  const english = englishSounds();
  return words.filter((word) => {
    const spoken = tails.get(word) ?? [];
    if (spoken.length === 0) {
      return !english.has(word.toLowerCase());
    }
    const guessed = pronounce(word).flat().map(({ tail }) => tail);
    return guessed.some((guess) => spoken.some((tail) => rhymesOnEnd(tail, guess)));
  });
}

/**
 * Whether `guess` is the whole tail, or its last part as in a compound. A long
 * vowel in the last syllable has to be long: "Zombies" does not end like "dies".
 */
function rhymesOnEnd(tail, guess) {
  const end = tail.slice(-guess.length);
  const isLongEnd = /^[AEIOUÖÜ][^aeiouöü@123]*$/.test(guess);
  return end.toLowerCase() === guess.toLowerCase() && (end[0] === guess[0] || (end !== tail && !isLongEnd));
}

/** Keeps "Kleine" out next to "kleine", and both of "Liebe" and "liebe", the usual one first. */
function usualSpellings(spellings, counts) {
  if (spellings.length < 2) {
    return spellings;
  }
  const count = (word) => counts.get(word) ?? 0;
  const [first, ...others] = spellings.toSorted((a, b) => count(b) - count(a) || rankUnseen(a) - rankUnseen(b));
  return [first, ...others.filter((word) => count(word) > count(first) * MIN_CASE_SHARE)];
}

/** Without a sentence to learn from, a word in -en is a verb and any other a noun. */
function rankUnseen(word) {
  return word.endsWith("en") === (word === word.toLowerCase()) ? 0 : 1;
}

/** Counts how words are spelled inside of sentences, where a capital means a noun. */
function spellingCounts() {
  const sentences = execFileSync("bunzip2", ["-kc", join(folder, "de-sentences.tsv.bz2")], { encoding: "utf8", maxBuffer: 1e9 });
  const counts = new Map();
  for (const [word] of sentences.matchAll(/(?<=\p{L},? )\p{L}+/gu)) {
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return counts;
}

/** "night n'It": each word with its sounds, further pronunciations behind it. */
function englishWords() {
  const allowed = new Set(
    execFileSync("unzip", ["-p", join(folder, "enable2k.zip"), "WORD.LST"], { encoding: "utf8", maxBuffer: 1e7 }).split(/\r?\n/),
  );
  const sounds = englishSounds();
  const frequent = frequentWords("en").filter((word) => allowed.has(word));
  const contractions = [...sounds.keys()].filter((word) => CONTRACTIONS.some((pattern) => pattern.test(word)));
  return [...frequent.slice(0, CONTRACTIONS_RANK), ...contractions, ...frequent.slice(CONTRACTIONS_RANK)]
    .filter((word) => sounds.has(word) && !isSlur(word, "en"))
    .map((word) => [word.replace(/^i(?='|$)/, "I"), ...new Set(sounds.get(word))].join(" "));
}

function englishSounds() {
  const sounds = new Map();
  for (const line of linesOf("cmudict.dict")) {
    const [entry, ...phones] = line.split(" #")[0].split(" ");
    const word = entry.replace(/\(\d+\)$/, "");
    sounds.set(word, [...(sounds.get(word) ?? []), encoded(phones)]);
  }
  return sounds;
}

/** Writes ' in front of the vowel with the main stress and , in front of a side stress. */
function encoded(phones) {
  return phones
    .map((phone) => {
      const mark = phone.endsWith("1") ? "'" : phone.endsWith("2") ? "," : "";
      return mark + LETTER_OF_SOUND[phone.replace(/\d$/, "")];
    })
    .join("");
}
