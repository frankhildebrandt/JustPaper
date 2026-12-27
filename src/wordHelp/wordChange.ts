import type { SourceRange } from "../highlightRange";
import type { TextChange } from "../markdown/editor";

/** Puts `word` at the range, apart from the words next to it; `caret` is right behind it. */
export function wordChange(
  text: string,
  { from, to }: SourceRange,
  word: string,
): { change: Required<TextChange>; caret: number } {
  const isInsertion = from === to;
  const front = isInsertion && touchesWordInFront(text.slice(0, from)) ? " " : "";
  const back = isInsertion && touchesWordBehind(text.slice(to)) ? " " : "";
  return { change: { from, to, insert: front + word + back }, caret: from + front.length + word.length };
}

/** Whether a word ends right there, closing quotes and markup included. */
function touchesWordInFront(text: string): boolean {
  return /[\p{L}\p{N}]\S*$/u.test(text) && !/[([{„‚«‹]$/.test(text);
}

/** Whether a word starts right there, opening quotes and markup included. */
function touchesWordBehind(text: string): boolean {
  return /^\S*[\p{L}\p{N}]/u.test(text) && !/^[)\]}“”’»›.,;:!?…]/.test(text);
}
