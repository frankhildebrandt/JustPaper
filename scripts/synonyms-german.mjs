/** Notes that tell a writer whether a word fits, as OpenThesaurus writes them. */
const SHOWN = new Set(
  (
    "ugs.|geh.|fachspr.|veraltet|veraltend|derb|vulg.|abwertend|stark abwertend|leicht abwertend|salopp|scherzhaft|scherzhaft-ironisch|" +
    "ironisch|selten|sehr selten|historisch|altertümelnd|altertümlich|dichterisch|poetisch|literarisch|biblisch|bildungssprachlich|" +
    "Jargon|NS-Jargon|DDR|jugendsprachlich|Kindersprache|Babysprache|Amtsdeutsch|amtlich|Papierdeutsch|verhüllend|euphemistisch|beleidigend|" +
    "regional|landschaftlich|österr.|schweiz.|norddeutsch|süddt.|bayr.|bairisch|ruhrdt.|schwäbisch|rheinisch|berlinerisch|kölsch|" +
    "sächsisch|hessisch|fränk.|plattdeutsch|südtirolerisch|wienerisch|ostdeutsch|Abkürzung|Kurzform|Plural|männl.|weibl."
  ).split("|"),
);
/** Notes about the word that do not change where it fits. */
const HIDDEN = new RegExp(
  "^(?:Hauptform|fig\\.|auch fig|variabel|Spruch|Sprichwort|sprichwörtlich|floskelhaft|Redensart|Zitat|Neologismus|Anglizismus|Denglisch|" +
    "Scheinanglizismus|Schlagwort|Modewort|Gemeinplatz|Verstärkung|Einschub|Anrede|Adjektiv|Adverb|Adv\\.|Adj\\.|Pronomen|Konjunktion|" +
    "alte Schreibung|Markenname|Eigenname|Handelsname|übertreibend|kommentierend|negativ|positiv|emotional|auch ironisch|" +
    "engl\\.|lat\\.|franz\\.|ital\\.|span\\.|nachgestellt|formelhaft|fälschlich|distanzsprachlich|mediensprachlich|werbesprachlich|.*isch$)",
);
/** What stands for someone or something in the text around the phrase. */
const PLACEHOLDER = "jemand(?:e[nms])?|einer Sache|sich|etwas";
const FRONT = new RegExp(`^(?:\\(([^()]*)\\)|(${PLACEHOLDER})) (?=\\S)`);
const BACK = /(?<=\S) \(([^()]*)\)$/;
/** Phrases with a gap inside cannot go into a text as they are. */
const HAS_GAP = /jemand|jmd|einer Sache|(?:^|\s)(?:an|auf|aus|bei|durch|für|gegen|in|mit|nach|über|um|von|vor|zu) etwas(?:\s|$)/i;
const PLAIN = /^[\p{L}\p{M}\d][\p{L}\p{M}\d .’'-]*$/u;
const MAX_WORDS = 6;
const MAX_HINT = 30;

/** Reads OpenThesaurus, which has one meaning in each line. */
export function germanMeanings(text) {
  return text
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => ({ terms: ranked(line.split(";").flatMap((entry) => termOf(entry.trim()) ?? [])) }));
}

/**
 * Takes a term apart: "(sich) sehnen (nach) (geh.)" becomes "sehnen" with the
 * note "sich … nach, geh.". Nothing in parentheses is part of the text.
 */
function termOf(entry) {
  const { text: tail, taken: back } = takeAll(entry, BACK);
  const { text: core, taken: front } = takeAll(tail, FRONT);
  const text = withoutParentheses(core);
  if (text === undefined || !isUsable(text) || entry.includes("NS-Jargon")) {
    return undefined;
  }
  const isNote = (group) => group.split(", ").some((part) => SHOWN.has(part) || HIDDEN.test(part));
  const marks = back.filter(isNote).flatMap((group) => group.split(", "));
  const notes = [...new Set(marks.filter((mark) => SHOWN.has(mark)))];
  const behind = back.filter((group) => !isNote(group)).toReversed();
  return {
    text,
    note: [surroundings(front, behind), ...notes].filter(Boolean).join(", "),
    isMain: marks.includes("Hauptform"),
    isLabeled: notes.length > 0,
    isDerb: marks.includes("derb") || marks.includes("vulg."),
  };
}

/** Ranks a meaning for each of its words: best for the main one, and last for those that only fit with a note. */
function ranked(terms) {
  const hasMain = terms.some(({ isMain }) => isMain);
  const rank = ({ isMain, isLabeled, note }) => (isLabeled ? 4 : isMain ? 0 : note ? 3 : hasMain ? 2 : 1);
  return terms.map((term) => ({ ...term, rank: rank(term) }));
}

/** Takes off everything `pattern` finds at one end of `text`, the outermost first. */
function takeAll(text, pattern) {
  const taken = [];
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    taken.push(match[1] ?? match[2]);
    text = text.replace(pattern, "");
  }
  return { text, taken };
}

/** Drops what is in parentheses; undefined if a phrase would be left with a gap or half a word. */
function withoutParentheses(text) {
  const isPhrase = text.includes(" ");
  if (/\([^)]*\.\.\./.test(text) || (isPhrase && /[^\s(]\(|\)[^\s)]/.test(text))) {
    return undefined;
  }
  return text.replace(/\([^()]*\)/g, "").replace(/\s+/g, " ").trim();
}

function isUsable(text) {
  const words = text.split(" ");
  return PLAIN.test(text) && !text.includes("..") && !HAS_GAP.test(text) && words.length <= MAX_WORDS && !(words.length > 2 && text.endsWith("."));
}

/** "sich … nach": what the writer has to add around the word, or only in front of it if the rest is too long. */
function surroundings(front, behind) {
  const [before, after] = [front.join(" "), behind.join(", ").replace(/ ?\.\.\.$/, "")];
  if (before === "" && !/^\p{Ll}/u.test(after)) {
    return short(after);
  }
  return short([before, "…", after].filter(Boolean).join(" ")) || short(before && `${before} …`);
}

function short(hint) {
  return hint.length > MAX_HINT || /[;|!]|\.\.\./.test(hint) ? "" : hint;
}
