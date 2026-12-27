import { withEndings, type Base, type EndingRule } from "./base";
import { IRREGULAR_ADJECTIVES, UMLAUT_ADJECTIVE, VERBS_OF_STEM } from "./germanIrregular";

const drop = (...endings: string[]): EndingRule[] => endings.map((ending) => [ending, ""]);

const NOUN_ENDINGS: readonly EndingRule[] = [
  ...drop("e", "er", "n", "en", "ern", "s", "es", "se", "sen", "ses", "nen"),
  ["en", "a"],
  ["en", "um"],
  ["en", "us"],
  ["a", "um"],
];
const ADJECTIVE_ENDINGS = drop("", "e", "en", "em", "er", "es");
const DEGREE_ENDINGS = drop("er", "st", "est");
const VERB_ENDINGS = drop("e", "st", "est", "t", "et", "te", "test", "ten", "tet", "ete", "etest", "eten", "etet");
/** Endings of a changed stem, as in "gabst"; "e" needs an umlaut, as in "gäbe". */
const STRONG_ENDINGS = drop("", "st", "est", "t", "et", "n", "en");
const SUBJUNCTIVE_ENDINGS = [...STRONG_ENDINGS, ...drop("e")];
const VERB_PREFIX =
  /^(?:ab|an|auf|aus|be|bei|da|dar|durch|ein|emp|ent|er|fern|fest|fort|frei|ge|her|hin|hoch|los|miss|mit|nach|nieder|r|statt|teil|um|unter|ver|vor|weg|weiter|wider|wieder|zer|zu|zurecht|zurück|zusammen|über)*$/;
/** "auf-ge-macht" and "auf-zu-machen". */
const PARTICIPLE = /^(.*?)ge(.{2,}?)e?t$/;
const WITH_ZU = /^(.{2,})zu(.{2,}n)$/;

/**
 * Lists what a German word may be a form of, nouns with a capital. Much of it
 * is no word at all; the caller keeps what the dictionary knows. Verbs come
 * first for a word in lower case, nouns for any other.
 */
export function germanBases(word: string): Base[] {
  const form = word.toLowerCase();
  const singular = plain(form) === form ? [] : [plain(form)];
  const nouns = [...singular, ...withoutUmlaut(withEndings(form, NOUN_ENDINGS))].map(
    (base) => base[0].toUpperCase() + base.slice(1),
  );
  const others = [...verbs(form), ...adjectives(form)];
  const bases = word === form ? [...others, ...nouns] : [...nouns, ...others];
  return [...new Set(bases)].filter((base) => base !== word).map((base) => ({ word: base }));
}

/** "schönsten" to "schön", "ältere" to "alt", "dunkle" to "dunkel", "teure" to "teuer". */
function adjectives(form: string): string[] {
  const positives = withEndings(form, ADJECTIVE_ENDINGS);
  const stems = [...positives, ...positives.flatMap((stem) => withEndings(stem, DEGREE_ENDINGS)).map(withoutDegreeUmlaut)];
  return stems.flatMap((stem) => [
    stem,
    ...withEndings(stem, [["l", "el"], ["r", "er"]]),
    ...(Object.hasOwn(IRREGULAR_ADJECTIVES, stem) ? [IRREGULAR_ADJECTIVES[stem]] : []),
  ]);
}

/** "ält" to "alt", but "schön" is no form of "schon". */
function withoutDegreeUmlaut(stem: string): string {
  return UMLAUT_ADJECTIVE.test(plain(stem)) ? plain(stem) : stem;
}

function verbs(form: string): string[] {
  const participles = withEndings(form, ADJECTIVE_ENDINGS);
  const stems = [...withoutUmlaut(withEndings(form, VERB_ENDINGS)), ...participles.flatMap(participleStem)];
  return [
    ...strongVerbs(form, participles),
    ...stems.flatMap(infinitives),
    ...participles.flatMap((participle) => withEndings(participle, [["nd", "n"]])),
    ...(WITH_ZU.test(form) ? [form.replace(WITH_ZU, "$1$2")] : []),
  ];
}

function participleStem(participle: string): string[] {
  const [, prefix, stem] = PARTICIPLE.exec(participle) ?? [];
  return stem === undefined ? [] : [prefix + stem];
}

/** "mach" to "machen", "lächel" and "lächl" to "lächeln". */
function infinitives(stem: string): string[] {
  return [
    `${stem}en`,
    ...(/e[lr]$/.test(stem) ? [`${stem}n`] : []),
    ...(/[^e]l$/.test(stem) ? [`${stem.slice(0, -1)}eln`] : []),
  ];
}

/** Looks for a changed stem behind a prefix, so "verging" leads to "vergehen". */
function strongVerbs(form: string, participles: readonly string[]): string[] {
  const indicative = plain(form);
  const stems = [
    ...withEndings(form, STRONG_ENDINGS),
    ...(indicative === form ? [] : withEndings(indicative, SUBJUNCTIVE_ENDINGS)),
    ...participles.filter((participle) => /[nt]$/.test(participle)),
  ];
  return stems.flatMap((stem) =>
    Array.from(stem, (_, at) => [stem.slice(0, at), stem.slice(at)])
      .filter(([prefix]) => VERB_PREFIX.test(prefix))
      .flatMap(([prefix, changed]) => (VERBS_OF_STEM.get(changed) ?? []).map((verb) => prefix + verb)),
  );
}

/** Adds each word without its last umlaut: "häus" and "haus". */
function withoutUmlaut(words: readonly string[]): string[] {
  return words.flatMap((word) => [word, plain(word)]);
}

function plain(word: string): string {
  return word.replace(/[äöü](?=[^aouäöü]*u?[^aouäöü]*$)/, (umlaut) => ({ ä: "a", ö: "o", ü: "u" })[umlaut]!);
}
