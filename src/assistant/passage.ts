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

/**
 * Finds `passage` again after the text around it may have changed: the
 * occurrence closest to its old place, or undefined if it is gone.
 */
export function findPassage(source: string, passage: Passage): SourceRange | undefined {
  const before = source.lastIndexOf(passage.text, passage.from);
  const after = source.indexOf(passage.text, passage.from);
  const starts = [before, after].filter((start) => start >= 0);
  if (starts.length === 0) {
    return undefined;
  }
  const from = starts.reduce((near, start) =>
    Math.abs(start - passage.from) < Math.abs(near - passage.from) ? start : near,
  );
  return { from, to: from + passage.text.length };
}
