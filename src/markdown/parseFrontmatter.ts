import type { Text } from "@codemirror/state";

const FENCE = "---";

/** Use the same exact closing line as the document parser. */
export function frontmatterBody(source: string): string | undefined {
  const end = closingFenceEnd(linesOf(source));
  return end === undefined
    ? undefined
    : source.slice(FENCE.length + 1, end - FENCE.length);
}

/**
 * End of the frontmatter of `doc` (past the closing fence's newline), or
 * undefined when the document does not open with a closed `---` fence.
 */
export function frontmatterEndOf(doc: Text): number | undefined {
  const fenceTo = closingFenceEnd(doc.iterLines());
  if (fenceTo === undefined) {
    return undefined;
  }
  return fenceTo < doc.length ? fenceTo + 1 : fenceTo;
}

/**
 * Offset just past the closing `---` line when the first line is `---`.
 */
function closingFenceEnd(lines: Iterable<string>): number | undefined {
  let offset = 0;
  let first = true;
  for (const line of lines) {
    if (first && line !== FENCE) {
      return undefined;
    }
    if (!first && line === FENCE) {
      return offset + FENCE.length;
    }
    first = false;
    offset += line.length + 1;
  }
  return undefined;
}

/** Lazily yields the lines of `source`, without their newlines. */
function* linesOf(source: string): Generator<string> {
  let start = 0;
  while (start <= source.length) {
    const newline = source.indexOf("\n", start);
    if (newline === -1) {
      yield source.slice(start);
      return;
    }
    yield source.slice(start, newline);
    start = newline + 1;
  }
}
