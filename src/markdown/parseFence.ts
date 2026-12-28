import type { CodeblockBlock } from "./ast";

type FenceRange = Omit<CodeblockBlock, "kind">;

const MIN_FENCE_RUN = 3;

/**
 * Parses a fenced code block starting at `from`, opened by three or more of a
 * character in `marks`: backticks, or also the tildes of Markdown. The block
 * closes on a line holding only a run of that character at least as long.
 * Backticks followed by an info string containing another one are not a fence.
 * An unclosed fence runs to the end of the document.
 */
export function parseFence(source: string, from: number, marks = "`"): FenceRange | undefined {
  const mark = source.charAt(from);
  const run = marks.includes(mark) ? runLength(source, from, mark) : 0;
  if (run < MIN_FENCE_RUN) {
    return undefined;
  }
  const newlineAt = source.indexOf("\n", from);
  const openEnd = newlineAt === -1 ? source.length : newlineAt;
  const info = source.slice(from + run, openEnd);
  if (mark === "`" && info.includes(mark)) {
    return undefined;
  }
  const open = { from, to: newlineAt === -1 ? openEnd : newlineAt + 1 };
  const close = newlineAt === -1 ? undefined : findClosingFence(source, open.to, mark, run);
  const to = close?.to ?? source.length;
  return { from, to, open, close, language: info.trim() };
}

/**
 * Finds the first line from `lineStart` that closes a fence of `run` times `mark`.
 */
function findClosingFence(
  source: string,
  lineStart: number,
  mark: string,
  run: number,
): { from: number; to: number } | undefined {
  while (lineStart <= source.length) {
    const nextNewline = source.indexOf("\n", lineStart);
    const lineEnd = nextNewline === -1 ? source.length : nextNewline;
    if (closesFence(source.slice(lineStart, lineEnd), mark, run)) {
      return {
        from: lineStart,
        to: nextNewline === -1 ? lineEnd : nextNewline + 1,
      };
    }
    if (nextNewline === -1) {
      return undefined;
    }
    lineStart = nextNewline + 1;
  }
  return undefined;
}

/**
 * True when `line` is only a run of `mark` (plus trailing space) of length >= `run`.
 */
function closesFence(line: string, mark: string, run: number): boolean {
  const trimmed = line.trimEnd();
  return trimmed.length >= run && runLength(trimmed, 0, mark) === trimmed.length;
}

/** Only an equally long run closes inline code. Skip the entire opener on a miss. */
export function scanInlineCode(source: string, from: number, limit: number) {
  const width = runLength(source, from, "`", limit);
  const start = from + width;
  for (let cursor = start; cursor < limit;) {
    if (source[cursor] !== "`") {
      cursor++;
      continue;
    }
    const run = runLength(source, cursor, "`", limit);
    cursor += run;
    if (run === width) return { to: cursor, closed: true };
  }
  return { to: start, closed: false };
}

function runLength(source: string, from: number, mark: string, to = source.length): number {
  let cursor = from;
  while (cursor < to && source[cursor] === mark) {
    cursor += 1;
  }
  return cursor - from;
}
