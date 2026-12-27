import type { ProjectNote, SearchHit } from "./document/types";
import { lineEndAt } from "./markdown/syntax/lineBounds";

export const SEARCH_LIMIT = 200;

type LineHit = {
  line: number;
  text: string;
};

/**
 * Returns 1-based line hits for a case-insensitive substring query.
 * Lines split on LF or CRLF, so hit text never carries a trailing CR.
 */
export function searchLines(text: string, query: string): LineHit[] {
  if (query.trim().length === 0) {
    return [];
  }
  const needle = query.toLowerCase();
  const hits: LineHit[] = [];
  let start = 0;
  let line = 1;
  while (start < text.length && hits.length < SEARCH_LIMIT) {
    const end = lineEndAt(text, start);
    const textLine = text.slice(start, end).replace(/\r$/, "");
    if (textLine.toLowerCase().includes(needle))
      hits.push({ line, text: textLine });
    start = end + 1;
    line++;
  }
  return hits;
}

/** Both parsers return references in source order. Walk each note only forwards. */
export function incomingReferences<T extends { from: number }>(
  current: string,
  notes: readonly ProjectNote[],
  references: (source: string) => T[],
  resolve: (path: string, reference: T) => string | undefined,
): SearchHit[] {
  const hits: SearchHit[] = [];
  for (const { path, content } of notes) {
    if (path === current) continue;
    let line = 1;
    let start = 0;
    let end = lineEndAt(content, start);
    for (const ref of references(content)) {
      if (resolve(path, ref) !== current) continue;
      while (end < ref.from && end < content.length) {
        start = end + 1;
        end = lineEndAt(content, start);
        line++;
      }
      hits.push({
        path,
        line,
        text: content.slice(start, end).replace(/\r$/, ""),
      });
    }
  }
  return hits;
}
