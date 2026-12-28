import type { CodeblockBlock } from "./ast";

type FenceRange = Omit<CodeblockBlock, "kind">;

const MIN_FENCE_RUN = 3;
const MAX_INDENT = 3;

/** What Markdown allows before a fence: a small indent and the mark of a list item. */
const MARKDOWN_PREFIX = / {0,3}((?:[-+*]|\d{1,9}[.)]) {1,4})?/y;

/**
 * Parses a fenced code block on the line starting at `from`, opened by three or
 * more backticks. The block closes on a line holding only a run of that
 * character at least as long. `markdown` also allows tildes, up to three spaces
 * before either fence, and a block that begins right after the mark of a list
 * item, whose closing fence is indented by the width of that mark as well.
 * Backticks followed by an info string containing another one are not a fence.
 * An unclosed fence runs to the end of the document.
 */
export function parseFence(source: string, from: number, markdown = false): FenceRange | undefined {
  const { start, maxIndent } = markdown ? skipPrefix(source, from) : { start: from, maxIndent: 0 };
  const mark = source.charAt(start);
  const run = mark === "`" || (markdown && mark === "~") ? runLength(source, start, mark) : 0;
  if (run < MIN_FENCE_RUN) {
    return undefined;
  }
  const newlineAt = source.indexOf("\n", from);
  const openEnd = newlineAt === -1 ? source.length : newlineAt;
  const info = source.slice(start + run, openEnd);
  if (mark === "`" && info.includes(mark)) {
    return undefined;
  }
  const open = { from, to: newlineAt === -1 ? openEnd : newlineAt + 1 };
  const close = newlineAt === -1 ? undefined : findClosingFence(source, open.to, mark, run, maxIndent);
  const to = close?.to ?? source.length;
  return { from, to, open, close, language: info.trim() };
}

/** Returns where a Markdown fence may start and how far its closing one may be indented. */
function skipPrefix(source: string, from: number): { start: number; maxIndent: number } {
  MARKDOWN_PREFIX.lastIndex = from;
  const [prefix, listMark] = MARKDOWN_PREFIX.exec(source) ?? [""];
  return { start: from + prefix.length, maxIndent: MAX_INDENT + (listMark ? prefix.length : 0) };
}

/**
 * Finds the first line from `lineStart` that closes a fence of `run` times `mark`.
 */
function findClosingFence(
  source: string,
  lineStart: number,
  mark: string,
  run: number,
  maxIndent: number,
): { from: number; to: number } | undefined {
  while (lineStart <= source.length) {
    const nextNewline = source.indexOf("\n", lineStart);
    const lineEnd = nextNewline === -1 ? source.length : nextNewline;
    if (closesFence(source.slice(lineStart, lineEnd), mark, run, maxIndent)) {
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
 * True when `line` is only a run of `mark` of length >= `run`, after at most
 * `maxIndent` spaces and before any trailing ones.
 */
function closesFence(line: string, mark: string, run: number, maxIndent: number): boolean {
  const fence = line.slice(runLength(line, 0, " ", maxIndent)).trimEnd();
  return fence.length >= run && runLength(fence, 0, mark) === fence.length;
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
