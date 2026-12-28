import type { MarkRange } from "./markdown/ast";
import { parseFence, scanInlineCode } from "./markdown/parseFence";

const FENCE_MARKS = "`~";

/**
 * Returns fenced code blocks and single-line inline code spans in source
 * order. Inline spans close on a backtick run of the same length.
 */
export function codeRanges(source: string): MarkRange[] {
  const ranges: MarkRange[] = [];
  let lineStart = 0;
  while (lineStart < source.length) {
    const fence = parseFence(source, lineStart, FENCE_MARKS);
    if (fence) {
      ranges.push({ from: fence.from, to: fence.to });
      lineStart = fence.to;
      continue;
    }
    const newlineAt = source.indexOf("\n", lineStart);
    const lineEnd = newlineAt === -1 ? source.length : newlineAt;
    let cursor = lineStart;
    while (cursor < lineEnd) {
      if (source[cursor] !== "`") {
        cursor++;
        continue;
      }
      const { to, closed } = scanInlineCode(source, cursor, lineEnd);
      if (closed) ranges.push({ from: cursor, to });
      cursor = to;
    }
    lineStart = lineEnd + 1;
  }
  return ranges;
}

/** Returns the code range that contains `offset`, if any. */
export function codeRangeAt(
  ranges: readonly MarkRange[],
  offset: number,
): MarkRange | undefined {
  return ranges.find((range) => offset >= range.from && offset < range.to);
}
