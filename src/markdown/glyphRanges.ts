export type GlyphRange = { from: number; to: number };

/**
 * Splits `text` into code-point ranges (UTF-16 offsets), so a surrogate
 * pair such as an emoji is measured and hit-tested as one glyph instead
 * of two broken halves.
 */
export function glyphRanges(text: string): GlyphRange[] {
  const ranges: GlyphRange[] = [];
  let from = 0;
  for (const char of text) {
    ranges.push({ from, to: from + char.length });
    from += char.length;
  }
  return ranges;
}
