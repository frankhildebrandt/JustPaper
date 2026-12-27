import { lineEndAt, lineStartAt } from "./markdown/syntax/lineBounds";

export type OpenWikiQuery = { from: number; query: string };

/** A closing delimiter belongs to the current link only before the next opener on this line. */
export function openWikiQuery(
  source: string,
  caret: number,
): OpenWikiQuery | undefined {
  const start = lineStartAt(source, caret);
  const before = source.slice(start, caret);
  const open = before.lastIndexOf("[[");
  if (open === -1) return undefined;
  const query = before.slice(open + 2);
  if (/[[\]|]/.test(query)) return undefined;

  const after = source.slice(caret, lineEndAt(source, caret));
  const next = after.match(/\[\[|\]\]/);
  if (next?.[0] === "]]") return undefined;
  return { from: start + open, query };
}
