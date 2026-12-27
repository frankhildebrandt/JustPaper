const DEFAULT_INDENT = "  ";
const INDENTED_LINE = /^(\t| {2,8})\S/m;

/**
 * Returns the indentation a file already uses, judged by its first indented
 * line, so Tab continues the existing style.
 */
export function detectIndentUnit(text: string): string {
  return INDENTED_LINE.exec(text)?.[1] ?? DEFAULT_INDENT;
}
