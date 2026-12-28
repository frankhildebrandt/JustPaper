import { indexAtCaret, paragraphRanges, type SourceRange } from "../highlightRange";

export type Passage = SourceRange & { text: string };

/** The selected text, or the paragraph at the caret, without outer blanks. */
export function passageAt(source: string, selection: SourceRange): Passage {
  const paragraphs = paragraphRanges(source);
  const range = selection.from === selection.to ? paragraphs[indexAtCaret(paragraphs, selection.from)] : selection;
  return trimmed(source, range);
}

export function trimmed(source: string, { from, to }: SourceRange): Passage {
  const raw = source.slice(from, to);
  const text = raw.trim();
  const start = from + raw.length - raw.trimStart().length;
  return { from: start, to: start + text.length, text };
}

/**
 * Returns the part of `passage` that says `claim`, with the punctuation that
 * ends it, or the whole passage if the claim is worded differently.
 */
export function partSaying(passage: Passage, claim: string): Passage {
  const start = claim === "" ? -1 : passage.text.indexOf(claim);
  if (start < 0) {
    return passage;
  }
  const [end] = passage.text.slice(start + claim.length).match(/^[.!?…“”"»]*/) ?? [""];
  const text = claim + end;
  const from = passage.from + start;
  return { from, to: from + text.length, text };
}
