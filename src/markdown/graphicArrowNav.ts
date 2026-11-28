import { Prec } from "@codemirror/state";
import { Direction, keymap, type EditorView } from "@codemirror/view";
import { backendFor } from "./backendFor";
import { caretMoveSpec, logicalDirection } from "./caretMove";
import { posAtClick } from "./clickPosition";
import { featuresField, graphicField, showMarksField } from "./editorFields";
import { goalColumnField } from "./goalColumn";
import {
  caretRevealsTable,
  caretSkippedGraphic,
  enterGraphicAcross,
  enterGraphicAlong,
  type GraphicSpan,
} from "./graphicNav";
import { graphicWidgetFromDomPos } from "./graphicWidgetDom";
import type { Block } from "./parse";
import { docSource } from "./parsedDoc";
import {
  enterClientPoint,
  isVisualLineStep,
  sourcePosFromCodeClick,
  sourcePosFromTablePoint,
  visualLineProbeY,
} from "./visualPos";

/**
 * Arrow keys that enter and leave graphic widgets like visual text rows.
 */
export function graphicNavKeymap() {
  return Prec.highest(
    keymap.of([
      {
        key: "ArrowDown",
        run: (view) => enterGraphic(view, 1, "along"),
      },
      {
        key: "ArrowUp",
        run: (view) => enterGraphic(view, -1, "along"),
      },
      {
        key: "ArrowRight",
        run: (view) => enterGraphic(view, 1, "across"),
      },
      {
        key: "ArrowLeft",
        run: (view) => enterGraphic(view, -1, "across"),
      },
    ]),
  );
}

/**
 * Arrow motion: enter graphic widgets when needed, otherwise move by visual row
 * (soft wrap) / character — same geometry as click positioning. Vertical moves
 * keep a goal column across consecutive presses; horizontal moves follow the
 * text direction at the caret. The moved caret is scrolled into view.
 */
function enterGraphic(
  view: EditorView,
  direction: 1 | -1,
  axis: "along" | "across",
): boolean {
  if (!view.state.selection.main.empty) {
    return false;
  }
  const state = view.state;
  const source = docSource(state.doc);
  const graphic = state.field(graphicField);
  const showMarks = state.field(showMarksField);
  const blocks = backendFor(state).graphicBlocks(state);
  const spans = graphic && showMarks ? graphicSpans(blocks) : [];
  const caret = state.selection.main.head;
  const goalX =
    axis === "along"
      ? (state.field(goalColumnField) ?? caretScreenX(view, caret))
      : undefined;
  const step =
    axis === "across"
      ? logicalDirection(direction, view.textDirectionAt(caret) === Direction.RTL)
      : direction;

  let next: number | undefined =
    spans.length === 0
      ? undefined
      : axis === "along"
        ? enterGraphicAlong(source, spans, caret, step)
        : enterGraphicAcross(source, spans, caret, step);

  if (next === undefined && axis === "along") {
    next = moveVisualLine(view, step, goalX) ?? undefined;
    if (isVisualLineStep(caret, next) && spans.length > 0) {
      next = caretSkippedGraphic(source, spans, caret, next) ?? next;
    }
  }
  if (next === undefined && axis === "across") {
    const moved = view.moveByChar(state.selection.main, step === 1);
    next = moved.head;
    if (spans.length > 0) {
      next = caretSkippedGraphic(source, spans, caret, next) ?? next;
    }
  }
  if (!isVisualLineStep(caret, next) && axis === "along") {
    // Doc edge or failed probe — let CM handle / no-op.
    return next !== undefined && next === caret;
  }
  if (next === undefined) {
    return false;
  }
  const span = spans.find((entry) =>
    caretRevealsTable(source, entry, next),
  );
  // Only map onto the widget when entering from outside — interior motion
  // keeps the visual-line target (and avoids stale/wrong widget hits).
  if (span && !caretRevealsTable(source, span, caret)) {
    next = refineGraphicEnter(
      view,
      blocks,
      span,
      next,
      caret,
      goalX,
      step,
      axis,
    );
  }
  view.dispatch(caretMoveSpec(next, goalX));
  return true;
}

/**
 * Screen x of the caret at `pos` (falling back to the previous character).
 */
function caretScreenX(view: EditorView, pos: number): number | undefined {
  const coords =
    view.coordsAtPos(pos) ?? (pos > 0 ? view.coordsAtPos(pos - 1) : null);
  return coords && Number.isFinite(coords.left) ? coords.left : undefined;
}

/**
 * Moves one soft-wrapped visual row, aiming for the goal column `goalX`
 * (the caret's own x when no goal is known).
 */
function moveVisualLine(
  view: EditorView,
  direction: 1 | -1,
  goalX: number | undefined,
): number | null {
  const caret = view.state.selection.main.head;
  let box = view.coordsAtPos(caret);
  if (!box || !Number.isFinite(box.left)) {
    box = view.coordsAtPos(Math.max(0, caret - 1));
  }
  if (!box || !Number.isFinite(box.left)) {
    return view.moveVertically(view.state.selection.main, direction === 1).head;
  }
  const x = goalX ?? box.left;
  const y = visualLineProbeY(box, direction);
  const probed = posAtClick(view, x, y);
  if (probed !== null && probed !== caret) {
    return probed;
  }
  return view.moveVertically(view.state.selection.main, direction === 1).head;
}

/**
 * Maps arrow-enter onto the rendered widget at the goal column (or the
 * caret's own x for horizontal moves).
 */
function refineGraphicEnter(
  view: EditorView,
  blocks: Block[],
  span: GraphicSpan,
  fallback: number,
  caret: number,
  goalX: number | undefined,
  direction: 1 | -1,
  axis: "along" | "across",
): number {
  const widget = findGraphicWidget(view, span.from);
  if (!widget) {
    return fallback;
  }
  let caretCoords = view.coordsAtPos(caret);
  if (
    (!caretCoords || !Number.isFinite(caretCoords.left)) &&
    caret > 0
  ) {
    caretCoords = view.coordsAtPos(caret - 1);
  }
  const left =
    goalX ??
    (caretCoords && Number.isFinite(caretCoords.left)
      ? caretCoords.left
      : undefined);
  const point = enterClientPoint(
    left !== undefined && caretCoords
      ? {
          left,
          top: caretCoords.top,
          bottom: caretCoords.bottom,
        }
      : left !== undefined
        ? { left, top: 0, bottom: 0 }
        : null,
    widget.getBoundingClientRect(),
    direction,
    axis,
  );
  if (widget.classList.contains("md-table-wrap")) {
    return (
      sourcePosFromTablePoint(
        (from, to) => view.state.doc.sliceString(from, to),
        span.from,
        widget,
        point.x,
        point.y,
        view.state.field(featuresField),
      ) ?? fallback
    );
  }
  if (widget.classList.contains("md-code-card")) {
    const block = blocks.find(
      (entry) => entry.kind === "codeblock" && entry.from === span.from,
    );
    if (block?.kind === "codeblock") {
      const bodyTo = block.close?.from ?? block.to;
      const body = view.state.doc.sliceString(block.open.to, bodyTo);
      return sourcePosFromCodeClick(
        block.open.to,
        body,
        widget,
        point.x,
        point.y,
      );
    }
  }
  return fallback;
}

/**
 * Finds the DOM node for a graphic widget starting at `pos`.
 * Matches the widget for this position only — never the first widget in content.
 */
function findGraphicWidget(
  view: EditorView,
  pos: number,
): HTMLElement | null {
  const probe = (at: number): HTMLElement | null => {
    try {
      const { node, offset } = view.domAtPos(at);
      const widget = graphicWidgetFromDomPos(node, offset);
      if (!widget) {
        return null;
      }
      // Block widgets report their replace-from via posAtDOM.
      const widgetPos = view.posAtDOM(widget);
      if (Math.abs(widgetPos - at) > 1) {
        return null;
      }
      return widget;
    } catch {
      return null;
    }
  };
  return probe(pos) ?? (pos > 0 ? probe(pos - 1) : null);
}

/** The source ranges of the graphic blocks. */
function graphicSpans(blocks: Block[]): GraphicSpan[] {
  return blocks.map((block) => ({ from: block.from, to: block.to }));
}
