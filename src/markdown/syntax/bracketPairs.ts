import { scanInlineCode } from "../parseFence";

/**
 * Pairs every `[` with its balancing `]` (offsets into `text`). Backslash
 * escapes and code spans are skipped because they bind tighter than link
 * brackets in CommonMark. Unbalanced brackets are left out.
 */
export function bracketPairs(text: string): Map<number, number> {
  const pairs = new Map<number, number>();
  const open: number[] = [];
  let pos = 0;
  while (pos < text.length) {
    const char = text[pos];
    if (char === "\\") {
      pos += 2;
      continue;
    }
    if (char === "`") {
      pos = scanInlineCode(text, pos, text.length).to;
      continue;
    }
    if (char === "[") {
      open.push(pos);
    } else if (char === "]" && open.length > 0) {
      pairs.set(open.pop()!, pos);
    }
    pos += 1;
  }
  return pairs;
}
