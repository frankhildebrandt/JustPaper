import { EditorSelection, type SelectionRange } from "@codemirror/state";
import {
  Direction,
  type EditorView,
  type MouseSelectionStyle,
  type ViewUpdate,
} from "@codemirror/view";
import { posAtClick } from "./clickPosition";
import {
  pointerRangeAt,
  spanPointerRanges,
  visualRowRangeAt,
  type VisualRowHit,
} from "./pointerSelection";

type PointerPoint = { pos: number; bias: number };
const recentPointerClicks = new WeakMap<EditorView, PointerPoint>();

/**
 * Keeps CodeMirror's standard mouse gesture engine while replacing only its
 * coordinate mapping, which must account for JustPaper's hidden markdown
 * marks and rendered widgets.
 */
export function paperMouseSelectionStyle(
  view: EditorView,
  startEvent: MouseEvent,
): MouseSelectionStyle | null {
  if (startEvent.button !== 0) {
    return null;
  }
  let startPoint = pointerPoint(view, startEvent);
  const recent = recentPointerClicks.get(view);
  if (startEvent.detail > 1 && !startPoint && recent) {
    startPoint = recent;
  }
  if (!startPoint) {
    return null;
  }
  if (startEvent.detail === 1) {
    recentPointerClicks.set(view, startPoint);
  } else if (startEvent.detail >= 3) {
    recentPointerClicks.delete(view);
  }

  const clickCount: 1 | 2 | 3 =
    startEvent.detail >= 3 ? 3 : startEvent.detail === 2 ? 2 : 1;
  let startPos = startPoint.pos;
  let startRange = pointerRangeForView(
    view,
    startPoint,
    startEvent,
    clickCount,
  );
  let startSelection = view.state.selection;

  return {
    update(update: ViewUpdate): void {
      if (!update.docChanged) {
        return;
      }
      startPos = update.changes.mapPos(startPos);
      startRange = startRange.map(update.changes);
      startSelection = startSelection.map(update.changes);
    },
    get(
      currentEvent: MouseEvent,
      extend: boolean,
      multiple: boolean,
    ): EditorSelection {
      const currentPoint = pointerPoint(view, currentEvent, true) ?? startPoint;
      const currentRange =
        currentEvent.clientX === startEvent.clientX &&
        currentEvent.clientY === startEvent.clientY
          ? startRange
          : pointerRangeForView(
              view,
              currentPoint,
              currentEvent,
              clickCount,
            );
      if (extend) {
        return startSelection.replaceRange(
          startSelection.main.extend(
            currentRange.from,
            currentRange.to,
            currentRange.assoc,
          ),
        );
      }
      const range = spanPointerRanges(
        startRange,
        currentRange,
        startPos,
        currentPoint.pos,
      );
      if (multiple) {
        return startSelection.addRange(range);
      }
      return EditorSelection.create([range]);
    },
  };
}

function pointerRangeForView(
  view: EditorView,
  point: PointerPoint,
  event: MouseEvent,
  clickCount: 1 | 2 | 3,
): SelectionRange {
  if (clickCount === 1 || clickCount === 2) {
    return pointerRangeAt(view.state, point.pos, clickCount, point.bias);
  }
  return visualRowRangeAt(
    view.state,
    point.pos,
    event.clientY,
    visualRowHitsNear(view, point.pos, event.clientY),
  );
}

/** Collects only the clicked visual row instead of scanning a long paragraph. */
function visualRowHitsNear(
  view: EditorView,
  position: number,
  clientY: number,
): VisualRowHit[] {
  const line = view.state.doc.lineAt(position);
  const boxesAt = (pos: number): VisualRowHit[] => {
    const hits: VisualRowHit[] = [];
    for (const side of [-1, 1] as const) {
      const box = view.coordsAtPos(pos, side);
      if (box) {
        hits.push({ pos, top: box.top, bottom: box.bottom });
      }
    }
    return hits;
  };
  const seed = boxesAt(position).sort(
    (a, b) =>
      Math.abs((a.top + a.bottom) / 2 - clientY) -
      Math.abs((b.top + b.bottom) / 2 - clientY),
  )[0];
  if (!seed) {
    return [];
  }
  const middle = (seed.top + seed.bottom) / 2;
  const slack = Math.max(2, (seed.bottom - seed.top) * 0.45);
  const onRow = (hit: VisualRowHit): boolean =>
    Math.abs((hit.top + hit.bottom) / 2 - middle) <= slack;
  const hits: VisualRowHit[] = [];
  hits.push(...boxesAt(position).filter(onRow));
  for (let pos = position - 1; pos >= line.from; pos -= 1) {
    const rowHits = boxesAt(pos).filter(onRow);
    if (rowHits.length === 0) {
      break;
    }
    hits.push(...rowHits);
  }
  for (let pos = position + 1; pos <= line.to; pos += 1) {
    const rowHits = boxesAt(pos).filter(onRow);
    if (rowHits.length === 0) {
      break;
    }
    hits.push(...rowHits);
  }
  return hits;
}

function pointerPoint(
  view: EditorView,
  event: MouseEvent,
  allowImprecise = false,
): PointerPoint | null {
  const pos = posAtClick(view, event.clientX, event.clientY);
  if (pos === null) {
    if (!allowImprecise) {
      return null;
    }
    const estimated = view.posAndSideAtCoords(
      { x: event.clientX, y: event.clientY },
      false,
    );
    return { pos: estimated.pos, bias: estimated.assoc };
  }
  const nativeSide = view.posAndSideAtCoords({
    x: event.clientX,
    y: event.clientY,
  });
  if (nativeSide?.pos === pos) {
    return { pos, bias: nativeSide.assoc };
  }
  const box = view.coordsAtPos(pos);
  const visuallyBefore =
    box && view.textDirectionAt(pos) === Direction.RTL
      ? event.clientX > (box.left + box.right) / 2
      : box && event.clientX < (box.left + box.right) / 2;
  const bias = visuallyBefore ? -1 : 1;
  return { pos, bias };
}
