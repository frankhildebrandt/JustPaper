import type { MarkRange } from "./ast";
import { scanInlineCode } from "./parseFence";

const DELIMITER_CELL = /^\s*:?-+:?\s*$/;

/**
 * True when `line` is a GFM delimiter row such as `| --- | :-: |`.
 */
export function isDelimiterRow(line: string): boolean {
  if (!line.includes("|") || !line.includes("-")) {
    return false;
  }
  const cells = untrimmedCellRanges(line);
  return (
    cells.length > 0 && cells.every(({ from, to }) => DELIMITER_CELL.test(line.slice(from, to)))
  );
}

/**
 * Indices of `|` that act as GFM cell separators in `line`.
 * Skips pipes inside `[[wiki|alias]]`, inline `` `code` ``, and `\|` escapes.
 */
export function structuralPipeIndices(line: string): number[] {
  const indices: number[] = [];
  let index = 0;
  while (index < line.length) {
    if (line[index] === "\\" && index + 1 < line.length) {
      index += 2;
      continue;
    }
    if (line.startsWith("[[", index)) {
      const close = line.indexOf("]]", index + 2);
      if (close === -1) {
        index += 1;
        continue;
      }
      index = close + 2;
      continue;
    }
    if (line[index] === "`") {
      index = scanInlineCode(line, index, line.length).to;
      continue;
    }
    if (line[index] === "|") {
      indices.push(index);
    }
    index += 1;
  }
  return indices;
}

/**
 * Ranges of the untrimmed cells of `line`, relative to the line start.
 */
export function untrimmedCellRanges(line: string): MarkRange[] {
  const cells: MarkRange[] = [];
  let start = 0;
  for (const pipe of structuralPipeIndices(line)) {
    if (pipe > 0) cells.push({ from: start, to: pipe });
    start = pipe + 1;
  }
  if (start < line.length || start === 0) cells.push({ from: start, to: line.length });
  return cells;
}

/**
 * Ranges of the trimmed cell contents of `line`, relative to the line start.
 */
export function rowCellRanges(line: string): MarkRange[] {
  return untrimmedCellRanges(line).map((cell) => trimRange(line, cell));
}

function trimRange(line: string, cell: MarkRange): MarkRange {
  let start = cell.from;
  let end = cell.to;
  while (start < end && isSpace(line[start])) {
    start += 1;
  }
  while (end > start && isSpace(line[end - 1])) {
    end -= 1;
  }
  return { from: start, to: end };
}

function isSpace(ch: string | undefined): boolean {
  return ch === " " || ch === "\t";
}
