import { lineEndAfter, lineEndAt, lineStartAt } from "./syntax/lineBounds";

type GraphicSpan = { from: number; to: number };

/** A widget consumes one trailing newline. Fences may already include it. */
export function widgetEnd(source: string, span: GraphicSpan): number {
  return source[span.to] === "\n" && source[span.to - 1] !== "\n"
    ? span.to + 1
    : span.to;
}

/** The caret at EOF also reveals a graphic that ends there. */
export function graphicRevealEnd(source: string, span: GraphicSpan): number {
  return span.to === source.length ? span.to : widgetEnd(source, span) - 1;
}

export function caretRevealsGraphic(
  source: string,
  span: GraphicSpan,
  caret: number,
): boolean {
  return caret >= span.from && caret <= graphicRevealEnd(source, span);
}

/**
 * Enter a graphic that CodeMirror would otherwise skip. Within revealed
 * source only take over on its first or last line, leaving interior movement
 * and soft wraps to the normal visual-line navigation.
 */
export function enterGraphicAlong(
  source: string,
  spans: GraphicSpan[],
  caret: number,
  direction: 1 | -1,
): number | undefined {
  const current = spans.find((span) =>
    caretRevealsGraphic(source, span, caret),
  );
  if (!current) {
    return direction === 1
      ? graphicAhead(source, spans, caret)
      : graphicBehind(source, spans, caret);
  }
  const line = lineStartAt(source, caret);
  if (direction === -1) {
    return current.from > 0 && line === lineStartAt(source, current.from)
      ? current.from - 1
      : undefined;
  }
  const end = widgetEnd(source, current);
  if (end === source.length || line !== lineStartAt(source, end - 1)) {
    return undefined;
  }
  // An empty line immediately after a widget paints the caret beside it.
  let at = end;
  while (restOfLineIsBlank(source, at)) {
    const next = lineEndAfter(source, at);
    if (next >= source.length) break;
    at = next;
  }
  return at;
}

/** Horizontal arrow entering a widget from the adjacent character. */
export function enterGraphicAcross(
  source: string,
  spans: GraphicSpan[],
  caret: number,
  direction: 1 | -1,
): number | undefined {
  if (spans.some((span) => caretRevealsGraphic(source, span, caret))) {
    return undefined;
  }
  if (direction === 1) {
    return spans.find((span) => span.from === caret + 1)?.from;
  }
  return spans.some((span) => widgetEnd(source, span) === caret)
    ? caret - 1
    : undefined;
}

/** Keep the anchor of an extended selection when opening a graphic. */
export function graphicSelection(
  head: number,
  shift: boolean,
  currentAnchor: number,
): { anchor: number; head?: number } {
  return shift ? { anchor: currentAnchor, head } : { anchor: head };
}

/**
 * A move landing inside or jumping over widgets enters the nearest one.
 * The far edge is exclusive, just as in CodeMirror's replace ranges.
 */
export function caretSkippedGraphic(
  source: string,
  spans: GraphicSpan[],
  from: number,
  to: number,
): number | undefined {
  let nearest: number | undefined;
  for (const span of spans) {
    if (from < span.from && to >= span.from) {
      nearest = Math.min(nearest ?? span.from, span.from);
    } else if (to < from) {
      const end = widgetEnd(source, span);
      if (from >= end && to < end) {
        nearest = Math.max(nearest ?? end - 1, end - 1);
      }
    }
  }
  return nearest;
}

function graphicAhead(
  source: string,
  spans: GraphicSpan[],
  caret: number,
): number | undefined {
  if (!restOfLineIsBlank(source, caret)) return undefined;
  let pos = lineEndAfter(source, caret);
  while (pos < source.length) {
    if (spans.some((span) => span.from === pos)) return pos;
    if (!restOfLineIsBlank(source, pos)) break;
    pos = lineEndAfter(source, pos);
  }
  return undefined;
}

function graphicBehind(
  source: string,
  spans: GraphicSpan[],
  caret: number,
): number | undefined {
  let start = lineStartAt(source, caret);
  if (start !== caret && !restOfLineIsBlank(source, caret)) return undefined;
  while (start > 0) {
    if (spans.some((span) => widgetEnd(source, span) === start))
      return start - 1;
    start = lineStartAt(source, start - 1);
    if (!restOfLineIsBlank(source, start)) break;
  }
  return undefined;
}

function restOfLineIsBlank(source: string, caret: number): boolean {
  return source.slice(caret, lineEndAt(source, caret)).trim().length === 0;
}
