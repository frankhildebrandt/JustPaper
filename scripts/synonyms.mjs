/**
 * Builds the thesaurus lists in src/synonyms/data from their public sources.
 * The raw files stay in the given folder.
 *
 *   node scripts/synonyms.mjs <empty folder for the downloads>
 *
 * Each line is one meaning, common ones first: "n:!term^2|note;~term". "n:" is
 * the part of speech, for English only. A term may be crude (!), only similar
 * and not to be found here (~), have a place among the meanings of its word
 * (^, 1 if missing), and a note.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { downloadAll, FREQUENCIES } from "./downloads.mjs";
import { englishForms, englishMeanings } from "./synonyms-english.mjs";
import { germanMeanings } from "./synonyms-german.mjs";
import { isCoarse, withoutUnwanted } from "./synonyms-unwanted.mjs";

const SOURCES = {
  ...FREQUENCIES,
  "openthesaurus.zip": "https://www.openthesaurus.de/export/OpenThesaurus-Textversion.zip",
  "english-wordnet.zip": "https://github.com/globalwordnet/english-wordnet/releases/download/2026-edition/english-wordnet-2026.zip",
};
const DATA = resolve(import.meta.dirname, "../src/synonyms/data");
/** How often a word of a phrase counts, compared to the word alone. */
const PHRASE_SHARE = 1e-3;

const folder = process.argv[2];
if (!folder) {
  throw new Error("Usage: node scripts/synonyms.mjs <folder for the downloads>");
}
await downloadAll(folder, SOURCES);
const wordnet = (name) => unzipped("english-wordnet.zip", `oewn2026/${name}`);
writeMeanings("de", germanMeanings(unzipped("openthesaurus.zip", "openthesaurus.txt")));
const english = writeMeanings("en", englishMeanings(wordnet));
writeList("en-forms", englishForms(wordnet, english, frequencies("en")));

function unzipped(archive, name) {
  return execFileSync("unzip", ["-p", join(folder, archive), name], { encoding: "utf8", maxBuffer: 1e9 });
}

function frequencies(language) {
  const lines = readFileSync(join(folder, `${language}-frequency.txt`), "utf8").split("\n");
  return new Map(lines.map((line) => line.split(" ")).map(([word, count]) => [word, Number(count)]));
}

/** Writes the meanings that still have a choice of words once the slurs are gone, and returns them. */
function writeMeanings(language, meanings) {
  const counts = frequencies(language);
  const kept = meanings
    .map(({ kind, terms }) => ({ kind, terms: distinct(withoutUnwanted(terms, language)) }))
    .filter(({ terms }) => terms.length > 1 && terms.some(({ isSimilar }) => !isSimilar))
    .map(({ kind, terms }) => ({ kind, terms: terms.map((term) => ({ ...term, count: countOf(term.text, counts) })) }))
    .map(({ kind, terms }) => ({ kind, terms: terms.toSorted(byUse), use: usualCount(terms) }))
    .toSorted((a, b) => b.use - a.use);
  writeList(language, kept.map(({ kind, terms }) => (kind ? `${kind}:` : "") + terms.map((term) => encoded(term, language)).join(";")));
  return kept;
}

function writeList(name, lines) {
  writeFileSync(join(DATA, `${name}.txt`), `${lines.join("\n")}\n`);
  console.log(`${name}: ${lines.length} lines`);
}

function distinct(terms) {
  return [...new Map(terms.toReversed().map((term) => [term.text.toLowerCase(), term])).values()].toReversed();
}

/** Counts a phrase by its rarest word, as part of what that word occurs. */
function countOf(text, counts) {
  const words = text.toLowerCase().split(" ");
  return Math.min(...words.map((word) => counts.get(word) ?? 0)) * PHRASE_SHARE ** (words.length > 1 ? 1 : 0);
}

/** The main word first, similar ones last, and plain words before those with a note or in a rare sense. */
function byUse(a, b) {
  const order = ({ isMain, isSimilar, note, isRare }) => (isMain ? 0 : 1) + (isRare ? 2 : 0) + (note ? 4 : 0) + (isSimilar ? 8 : 0);
  return order(a) - order(b) || b.count - a.count;
}

/** Tells how common a meaning is by the middle count of its words, as one can have many, and by how many they are. */
function usualCount(terms) {
  const counts = terms.filter(({ isSimilar }) => !isSimilar).map(({ count }) => count).toSorted((a, b) => b - a);
  return counts[Math.floor(counts.length / 2)] * counts.length;
}

function encoded({ text, note, rank, isDerb, isSimilar }, language) {
  return `${isDerb || isCoarse(text, language) ? "!" : ""}${isSimilar ? "~" : ""}${text}${rank === 1 ? "" : `^${rank}`}${note ? `|${note}` : ""}`;
}
