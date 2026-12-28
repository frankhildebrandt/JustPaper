import type { TextChange } from "../markdown/editor";

const MAX_BEFORE = 6_000;
const MAX_AFTER = 1_000;
/** The broken line at the cut, or only the broken word if that line is long. */
const BROKEN_START = /^(?:[^\n]{0,3000}\n|\S*\s)/;
const BROKEN_END = /(?:\n[^\n]{0,500}|\s\S*)$/;

/** What the next word follows without a space: a blank, or opening brackets, quotes, and markup. */
const OPENING = /(?:^|[\s([{„‚¿¡])["'“‘»«*_]*$/;
/** What follows a word without a space: a blank, punctuation, or closing quotes and markup. */
const CLOSING = /^(?:$|[\s.,;:!?)\]}%]|["'“”‘’»«*_]+(?:$|[\s.,;:!?…)\]}]))/;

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
 * paragraph, and those that stand there already count. What follows stays at
 * least as far away as it was. `caret` is right behind the text.
 */
export function continuationChange(
  source: string,
  at: number,
  text: string,
): { change: Required<TextChange>; caret: number } {
  const before = source.slice(0, at);
  const after = source.slice(at);
  const [lead] = text.match(/^\s*\n/) ?? [""];
  const body = lead === "" ? text.trimStart() : text.slice(lead.length);
  const wanted = Math.min(breaksIn(lead), 2);
  const inFront = breaksIn(before.slice(before.trimEnd().length));
  const behind = breaksIn(after.slice(0, after.length - after.trimStart().length));
  const apart = after.trim() === "" ? 0 : Math.min(Math.max(wanted, inFront + behind), 2);
  const front = gap(wanted - inFront, before, body);
  const back = gap(apart - behind, body, after);
  return { change: { from: at, to: at, insert: front + body + back }, caret: at + front.length + body.length };
}

function breaksIn(text: string): number {
  return text.split("\n").length - 1;
}

/** What is missing between two texts: line breaks, a space, or nothing. */
function gap(missingBreaks: number, left: string, right: string): string {
  if (missingBreaks > 0) {
    return "\n".repeat(missingBreaks);
  }
  return OPENING.test(left) || CLOSING.test(right) ? "" : " ";
}
