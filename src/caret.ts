/**
 * Returns the document offset at the start of a 1-based line.
 */
export function offsetAtLine(text: string, line: number): number {
  if (line <= 1) {
    return 0;
  }
  let remaining = line - 1;
  let offset = 0;
  while (remaining > 0) {
    const newline = text.indexOf("\n", offset);
    if (newline === -1) {
      return text.length;
    }
    offset = newline + 1;
    remaining -= 1;
  }
  return offset;
}

/**
 * Returns how many visual lines Page Up/Down should move, overlapping one line.
 */
export function linesPerPage(
  editorHeightPx: number,
  lineHeightPx: number,
): number {
  return Math.max(1, Math.floor(editorHeightPx / lineHeightPx) - 1);
}
