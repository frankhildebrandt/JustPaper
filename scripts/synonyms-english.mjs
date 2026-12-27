const PARTS = { n: "noun", v: "verb", a: "adj", r: "adv" };
/** Notes by the usage domain that WordNet gives a word, by its first name there. */
const NOTES = {
  colloquialism: "ugs.",
  slang: "Slang",
  archaism: "veraltet",
  British_English: "brit.",
  British_spelling: "brit.",
  American_English: "am.",
  American_spelling: "am.",
};
/** Notes by the remark in front of a definition. */
const REMARKS = [
  [/^\((?:[\w ]*)informal/, "ugs."],
  [/^\((?:[\w ]*)slang/, "Slang"],
  [/^\(British/, "brit."],
  [/^\((?:archaic|obsolete)/, "veraltet"],
];
const DROPPED = new Set(["ethnic_slur", "trade_name", "trademark", "basionym", "combining_form", "Australian_spelling", "Canadian_spelling"]);
const IS_INSULT = /^\((?:ethnic slur|offensive)|(?:offensive|disparaging|derogatory|insulting) (?:and \w+ )?(?:terms?|names?)\b/;
/** Files of the lexicographers with species, whose Latin names are capitalized. */
const SPECIES = new Set(["05", "20"]);
const PLAIN = /^[A-Za-zÀ-ÿ\d][A-Za-zÀ-ÿ\d .'-]*$/;
const MIN_FORM_COUNT = 20;

/**
 * Reads the meanings of the Open English WordNet. Adjectives also bring those
 * WordNet calls similar, as most have no other word with the same meaning.
 */
export function englishMeanings(read) {
  const synsets = new Map(Object.entries(PARTS).flatMap(([kind, part]) => read(`data.${part}`).split("\n").filter(isEntry).map((line) => synsetOf(kind, line))));
  const ranks = senseRanks(read("index.sense"));
  const domains = usageDomains(synsets);
  return [...synsets.values()].filter(({ isName }) => !isName).map((synset) => {
    const similar = synset.similar.flatMap((id) => termsOf(synsets.get(id), domains, ranks));
    return {
      kind: synset.kind,
      terms: [...termsOf(synset, domains, ranks), ...similar.map((term) => ({ ...term, isSimilar: true, rank: 1 }))],
    };
  });
}

/** Irregular forms in use: "went v go". */
export function englishForms(read, meanings, counts) {
  const known = new Set(meanings.flatMap(({ kind, terms }) => terms.filter(({ isSimilar }) => !isSimilar).map(({ text }) => `${kind} ${text}`)));
  return Object.entries(PARTS)
    .flatMap(([kind, part]) => read(`${part}.exc`).split("\n").filter(Boolean).map((line) => {
      const [form, ...bases] = line.split(" ");
      return { form, kind, bases: bases.filter((base) => base !== form && known.has(`${kind} ${base}`)) };
    }))
    .filter(({ form, bases }) => bases.length > 0 && (counts.get(form) ?? 0) >= MIN_FORM_COUNT)
    .flatMap(({ form, kind, bases }) => bases.map((base) => `${form} ${kind} ${base}`));
}

/** The license at the top of each file is indented. */
function isEntry(line) {
  return /^\d/.test(line);
}

/** Reads a line of a data file; the format is described in wndb(5WN). */
function synsetOf(kind, line) {
  const [data, gloss] = line.split(" | ");
  const [offset, file, , size, ...fields] = data.split(" ");
  const wordFields = 2 * parseInt(size, 16);
  const words = fields.slice(0, wordFields).filter((_, index) => index % 2 === 0);
  const pointers = [];
  for (let at = wordFields + 1; pointers.length < Number(fields[wordFields]); at += 4) {
    const [symbol, target, targetKind, ends] = fields.slice(at, at + 4);
    pointers.push({ symbol, id: `${targetKind}${target}`, source: parseInt(ends.slice(0, 2), 16) });
  }
  return [`${kind}${offset}`, {
    id: `${kind}${offset}`,
    kind,
    offset,
    isSpecies: SPECIES.has(file),
    words: words.map((word) => word.replace(/\(\w+\)$/, "")),
    gloss: gloss.trim(),
    isName: pointers.some(({ symbol }) => symbol === "@i"),
    similar: pointers.filter(({ symbol }) => symbol === "&").map(({ id }) => id),
    usages: pointers.filter(({ symbol }) => symbol === ";u"),
  }];
}

function usageDomains(synsets) {
  return new Map([...synsets].filter(([id]) => id.startsWith("n")).map(([id, { words }]) => [id, words[0]]));
}

/** "word offset" to the place of the meaning among those of the word. */
function senseRanks(index) {
  return new Map(index.split("\n").filter(Boolean).map((line) => line.split(" ")).map(([key, offset, rank]) => {
    const [lemma, sense] = key.split("%");
    return [`${lemma} ${"nvara"[sense[0] - 1]}${offset}`, Number(rank)];
  }));
}

function termsOf({ id, words, gloss, usages, isSpecies }, domains, ranks) {
  if (IS_INSULT.test(gloss)) {
    return [];
  }
  return words.flatMap((word, index) => {
    const uses = usages.filter(({ source }) => source === 0 || source === index + 1).map(({ id }) => domains.get(id));
    const text = word.replaceAll("_", " ");
    if (uses.some((use) => DROPPED.has(use)) || !PLAIN.test(text) || (isSpecies && /^[A-Z][a-z]+(?: [a-z]+)?$|^genus /.test(text))) {
      return [];
    }
    const remarks = REMARKS.filter(([pattern]) => pattern.test(gloss)).map(([, note]) => note);
    const notes = [...new Set([...uses.map((use) => NOTES[use]), ...remarks].filter(Boolean))];
    const rank = ranks.get(`${word.toLowerCase()} ${id}`) ?? 1;
    return [{ text, note: notes.join(", "), rank, isRare: rank > 2 }];
  });
}
