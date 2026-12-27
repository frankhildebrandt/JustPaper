import { isIrregular } from "./germanExceptions";

export type IsWord = (word: string) => boolean;

/** An unstressed prefix, but only in front of something that can carry the stress. */
export const PREFIX = new RegExp(
  "^(?:(?:be|ge)(?!i(?!n[nhk]|r)|u(?!r|n)|strig)|er|ver|zer|ent|emp)" +
    "(?=.*[aeiouäöü])(?!([^aeiouäöüh])\\1|[lmnr][^aeiouäöü]|ck|tz)" +
    "(?![^aeiouäöü]*e(?:[lmnrst]|[lr]n|st|nd|[lnr]s)?$)",
);
/** A prefix that a compound part leaves behind on its own. */
export const BARE_PREFIX = /^(?:be|ge|er|ver|zer|ent|emp)$/;
const PARTICLE =
  /^(?:a[bn]|auf|aus|bei|da|dar|durch|ein|eben|empor|fort|genau|her|hier|hin|in|inwie|irgend|los|mit|nach|neben|nieder|nirgend|so|sowie|über|um|un|unter|ur|vor|war|weg|wider|wie|wieder|wo|wor|zu|zurück)+$/;
const SHORT_HEAD = /^(?:a[bn]|in|so|um|wo|zu)$/;
/** Short words count as the last part only from these lists; most others are endings. */
const HEAD = /^(?:aus|auf|bus|dem|ein|fee|gas|her|hin|hof|mit|reh|see|tag|tee|tor|uns|von|vor|was|weg|weh|wem|wer|zug)$/;
/** Endings that are words as well but no part of a compound, such as "senden" in "passenden". */
const NO_HEAD =
  /^(?:test|stet|bar|sam|haft|tum|los|heit|keit|schaft|mals?|wärts|chen|de[nr]e[nrms]|genen|d?ung|l?inge?|gens?|send.*|tete|ger?e|gelte|zelt|erst|sche[rn]?|este[mnrs]?|end(?!l).*|ig.*|lich(?!te?[rs]?n?$).*|isch.*|innen)$/;
/** Verbs made from a word in -lich, such as "verwirklicht", have no "licht" in them. */
const VERB_OF_LICH = /^v?er.+licht/;

/** The last part of a compound: "Rathaus" ends in "haus", "daran" in "an". */
export function lastPart(word: string, known: IsWord): string {
  const stem = word.replace(PREFIX, "");
  if (stem !== word && known(stem)) {
    return lastPart(stem, known);
  }
  for (let at = 2; at <= word.length - 2; at++) {
    if (isHead(word.slice(at), word.slice(0, at), known)) {
      return lastPart(word.slice(at), known);
    }
  }
  return word;
}

function isHead(end: string, start: string, known: IsWord): boolean {
  switch (end.length) {
    case 2:
      return SHORT_HEAD.test(end) && PARTICLE.test(start);
    case 3:
      return HEAD.test(end) && (PARTICLE.test(start) || (start.length > 3 && isModifier(start, known)));
    default:
      return isLongHead(end, start, known);
  }
}

function isLongHead(end: string, start: string, known: IsWord): boolean {
  if (PARTICLE.test(start) && isIrregular(end)) {
    return true;
  }
  const isCompound = isModifier(start, known) || (end.length > 4 && /...[^aeiouäöü]$/.test(start));
  return isCompound && known(end) && !NO_HEAD.test(end) && !VERB_OF_LICH.test(start + end);
}

/** Whether `start` is a particle or a word, with or without its linking letters. */
function isModifier(start: string, known: IsWord): boolean {
  return (
    PARTICLE.test(start) ||
    (start.length > 2 && known(start)) ||
    (/..[^aeiouäöü]$/.test(start) && known(`${start}e`)) ||
    (start.length > 4 && known(start.replace(/(?:s|e?n)$/, "")))
  );
}
