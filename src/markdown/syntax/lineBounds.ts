/**
 * Start of the line holding `pos` in `source`.
 */
export function lineStartAt(source: string, pos: number): number {
  return pos > 0 ? source.lastIndexOf("\n", pos - 1) + 1 : 0;
}

/**
 * End of the line holding `pos` in `source`, before its newline.
 */
export function lineEndAt(source: string, pos: number): number {
  const newline = source.indexOf("\n", pos);
  return newline === -1 ? source.length : newline;
}

/**
 * Text of the line that starts at `start` in `source`, without its newline.
 */
export function lineAt(source: string, start: number): string {
  return source.slice(start, lineEndAt(source, start));
}

/**
 * Start of the line holding `pos` when only indentation precedes `pos`,
 * otherwise `pos` itself. Block widgets must cover whole lines.
 */
export function lineAlignedStart(source: string, pos: number): number {
  const start = lineStartAt(source, pos);
  return source.slice(start, pos).trim().length === 0 ? start : pos;
}

/**
 * End of the line holding `pos`, past its newline when one follows.
 */
export function lineEndAfter(source: string, pos: number): number {
  const end = lineEndAt(source, pos);
  return end < source.length ? end + 1 : end;
}
