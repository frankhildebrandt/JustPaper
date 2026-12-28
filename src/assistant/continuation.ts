import type { TextChange } from "../markdown/editor";

const MAX_BEFORE = 6_000;
const MAX_AFTER = 1_000;
/** The broken line at the cut, only the broken word if that line is long, or a halved emoji without any blank. */
const BROKEN_START = /^(?:[^\n]{0,3000}\n|\S*\s|[\uDC00-\uDFFF])/;
const BROKEN_END = /(?:\n[^\n]{0,500}|\s\S*|[\uD800-\uDBFF])$/;

/** What the next word follows without a space: a blank, or opening brackets, quotes, and markup. */
const OPENING = /(?:^|[\s([{„‚¿¡])["'“‘»«›‹*_]*$/;
/** What belongs to the word in front of it: punctuation, or closing quotes and markup, but no ellipsis. */
const ATTACHED = /^(?:(?!\.\.)[.,;:!?)\]}]|["'“”‘’»«›‹*_]+(?:$|[\s.,;:!?…)\]}]))/;
/** What else needs no space in front. */
const UNSPACED = /^(?:$|\s|%|\.\.)/;

/** The mark that ends a text, with the quotes, brackets, and markup it closes. The dots of an ellipsis are none. */
const LAST_MARK = /(?<!\.)([.,;:]|[!?]+)(["'“”‘’»«›‹)\]*_]*)$/;
const NEXT_MARK = /^(["'“”‘’»«›‹)\]*_]*)([.,;:!?…])/;

export type Context = { before: string; after: string };

/** The text around `at` that a continuation has to fit, cut at the end of a line where possible. */
export function contextAt(source: string, at: number): Context {
  const before = source.slice(Math.max(0, at - MAX_BEFORE), at);
  const after = source.slice(at, at + MAX_AFTER);
  return {
    before: at > MAX_BEFORE ? before.replace(BROKEN_START, "") : before,
    after: at + MAX_AFTER < source.length ? after.replace(BROKEN_END, "") : after,
  };
}

/**
 * Puts `text` at `at`. The line breaks it starts with ask for a new line or
 * paragraph, and those that stand there already count. Blanks that would end up
 * in the wrong place are replaced with it. `caret` is right behind the text.
 */
export function continuationChange(
  source: string,
  at: number,
  text: string,
): { change: Required<TextChange>; caret: number } {
  const before = source.slice(0, at);
  const after = source.slice(at);
  const breaks = Math.min(breaksIn(blanksAtStart(text)), 2);
  const front = joinFront(before, text, breaks);
  const body = withoutDoubledMark(front.body, after);
  const back = joinBack(before, body, after, breaks);
  const from = at - front.replaced;
  return {
    change: { from, to: at + back.replaced, insert: front.gap + body + back.gap },
    caret: from + front.gap.length + body.length,
  };
}

/**
 * Finds what goes between `before` and `text`, and how many blanks in front of
 * it give way. `text` keeps its indentation only on a line that has none yet.
 */
function joinFront(before: string, text: string, breaks: number): { gap: string; body: string; replaced: number } {
  const missing = breaks - breaksIn(blanksAtEnd(before));
  const startsLine = breaks > 0 && (missing > 0 || before.endsWith("\n"));
  const body = startsLine ? text.replace(/^\s*\n/, "") : text.trimStart();
  const [, blanks] = (breaks === 0 && ATTACHED.test(body) && before.match(/\S([^\S\n]+)$/)) || ["", ""];
  return { gap: gap(missing, before, body), body, replaced: blanks.length };
}

/**
 * Finds what goes between `body` and `after`, which stays at least as far away
 * from `before` as it was, and how many blanks behind the place give way.
 * Punctuation that belongs to `before` stays on its line.
 */
function joinBack(before: string, body: string, after: string, breaks: number): { gap: string; replaced: number } {
  const inFront = breaksIn(blanksAtEnd(before));
  const blanks = blanksAtStart(after);
  const staysClose = after.trim() === "" || (inFront === 0 && ATTACHED.test(after));
  const apart = staysClose ? 0 : Math.min(Math.max(breaks, inFront + breaksIn(blanks)), 2);
  const missing = apart - breaksIn(blanks);
  const splitsLine = missing > 0 && inFront === 0 && !blanks.includes("\n");
  return { gap: gap(missing, body, after), replaced: splitsLine ? blanks.length : 0 };
}

/**
 * Drops the mark that ends `text` when the next one takes its place. "!" and
 * "?" stay inside of quotes, and next to each other.
 */
function withoutDoubledMark(text: string, after: string): string {
  const last = text.match(LAST_MARK);
  const next = after.match(NEXT_MARK);
  if (!last || !next) {
    return text;
  }
  const [ending, mark, closing] = last;
  const isDirect = closing + next[1] === "";
  const isDoubled = /[.,;:]/.test(mark) || (isDirect && `.,;:${mark}`.includes(next[2]));
  return isDoubled ? text.slice(0, -ending.length) + closing : text;
}

function blanksAtStart(text: string): string {
  return text.slice(0, text.length - text.trimStart().length);
}

function blanksAtEnd(text: string): string {
  return text.slice(text.trimEnd().length);
}

function breaksIn(text: string): number {
  return text.split("\n").length - 1;
}

/** What is missing between two texts: line breaks, a space, or nothing. */
function gap(missingBreaks: number, left: string, right: string): string {
  if (missingBreaks > 0) {
    return "\n".repeat(missingBreaks);
  }
  return OPENING.test(left) || ATTACHED.test(right) || UNSPACED.test(right) ? "" : " ";
}
