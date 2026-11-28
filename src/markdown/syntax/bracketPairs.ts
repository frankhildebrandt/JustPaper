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
      pos = afterBacktickRun(text, pos);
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

/**
 * Skips a code span starting at `from`, or only its opening run when the
 * run is never closed by one of the same length.
 */
function afterBacktickRun(text: string, from: number): number {
  const runTo = runEnd(text, from);
  const size = runTo - from;
  let pos = runTo;
  while (pos < text.length) {
    const next = text.indexOf("`", pos);
    if (next === -1) {
      break;
    }
    const closeTo = runEnd(text, next);
    if (closeTo - next === size) {
      return closeTo;
    }
    pos = closeTo;
  }
  return runTo;
}

/** End of the backtick run starting at `from`. */
function runEnd(text: string, from: number): number {
  let pos = from;
  while (text[pos] === "`") {
    pos += 1;
  }
  return pos;
}
