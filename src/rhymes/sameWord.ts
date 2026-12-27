/**
 * Whether two words are too much alike to rhyme: other forms or spellings of
 * the same word, and compounds of it, as in "Haus", "Hause", "Rathaus", and
 * "Krankenhaus".
 */
export function isSameWord(a: string, b: string): boolean {
  const [short, long] = [spelling(a), spelling(b)].sort((one, other) => one.length - other.length);
  return short === long || isFormOf(short, long) || isCompoundOf(short, long);
}

/** Writes "Spaß" as "spass", "colour" as "color", "theatre" as "theater", and "realise" as "realize". */
function spelling(word: string): string {
  return word
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/ß/g, "ss")
    .replace(/our/, "or")
    .replace(/(?<=[bt])re(?=s?$)/, "er")
    .replace(/is(?=e[ds]?$|ing$)/, "iz");
}

/** Whether `long` is `short` with an ending: "Nacht", "nachts". */
function isFormOf(short: string, long: string): boolean {
  return short.length > 2 && long.length - short.length <= 2 && long.startsWith(short);
}

/**
 * Whether `long` puts a syllable in front of `short`: "room", "bedroom". Words
 * that start with a vowel are left out, as "heart" is no compound of "art".
 */
function isCompoundOf(short: string, long: string): boolean {
  const front = long.slice(0, -short.length);
  return short.length > 2 && long.endsWith(short) && /^[^aeiouäöü]/.test(short) && /[aeiouyäöü]/.test(front);
}
