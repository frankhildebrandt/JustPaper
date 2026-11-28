export type TableRowRange = {
  from: number;
  to: number;
};

const DELIMITER_CELL = /^\s*:?-+:?\s*$/;

/**
 * True when `line` is a GFM delimiter row such as `| --- | :-: |`.
 */
export function isDelimiterRow(line: string): boolean {
  if (!line.includes("|") || !line.includes("-")) {
    return false;
  }
  const cells = splitCells(line);
  return cells.length > 0 && cells.every((cell) => DELIMITER_CELL.test(cell));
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
      const close = line.indexOf("`", index + 1);
      if (close === -1) {
        index += 1;
        continue;
      }
      index = close + 1;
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
 * Splits a table row into cell strings, ignoring pipes inside wiki links / code.
 */
export function splitCells(line: string): string[] {
  return untrimmedCellRanges(line).map((cell) => line.slice(cell.from, cell.to));
}

/**
 * Ranges of the untrimmed cells of `line`, relative to the line start.
 */
export function untrimmedCellRanges(line: string): TableRowRange[] {
  const pipes = structuralPipeIndices(line);
  const cells: TableRowRange[] = [];
  let start = 0;
  for (const pipe of pipes) {
    cells.push({ from: start, to: pipe });
    start = pipe + 1;
  }
  cells.push({ from: start, to: line.length });
  const first = pipes[0] === 0 ? 1 : 0;
  const last =
    pipes.length > 0 && pipes[pipes.length - 1] === line.length - 1
      ? cells.length - 1
      : cells.length;
  return cells.slice(first, last);
}

/**
 * Ranges of the trimmed cell contents of `line`, relative to the line start.
 */
export function rowCellRanges(line: string): TableRowRange[] {
  return untrimmedCellRanges(line).map((cell) => trimRange(line, cell));
}

/**
 * Absolute ranges of trimmed cell contents in a table row.
 */
export function cellContentRanges(
  source: string,
  row: TableRowRange,
): TableRowRange[] {
  return rowCellRanges(source.slice(row.from, row.to)).map((cell) => ({
    from: row.from + cell.from,
    to: row.from + cell.to,
  }));
}

function trimRange(line: string, cell: TableRowRange): TableRowRange {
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
