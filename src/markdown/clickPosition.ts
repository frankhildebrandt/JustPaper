import type { EditorView } from "@codemirror/view";
import { nativeCaretFromPoint } from "./caretPoint";
import {
  bestPosOnLineByCoords,
  clickPosMatchesPoint,
  domPosFromGlyphPoint,
} from "./visualPos";

/**
 * Resolves a click to a document position using the visual row under the cursor.
 * Soft-wrap: never trust posAtCoords alone for the line — WebKit often reports
 * the next block for wrapped rows. Prefer the cm-line under the pointer, then
 * pick the offset via coordsAtPos on that line (and native caret as fallback).
 */
export function posAtClick(
  view: EditorView,
  clientX: number,
  clientY: number,
): number | null {
  // 1) Native caret — WKWebView soft-wrap is usually accurate here.
  const native = posFromNativeCaretPoint(view, clientX, clientY);
  if (native !== null) {
    return native;
  }

  // 2) cm-line under the pointer + coordsAtPos scan across its soft-wrap rows.
  const lineRange = docLineRangeFromDom(view, clientY);
  if (lineRange) {
    const scanned = bestPosOnLineByCoords(
      lineRange.from,
      lineRange.to,
      clientX,
      clientY,
      (pos) => view.coordsAtPos(pos),
    );
    if (scanned !== undefined) {
      return scanned;
    }
  }

  // 3) Glyph getClientRects mapping inside the cm-line.
  const lineEl = cmLineAtClientY(view.contentDOM, clientY);
  if (lineEl) {
    const domPos = domPosFromGlyphPoint(lineEl, clientX, clientY);
    if (domPos) {
      try {
        return view.posAtDOM(domPos.node, domPos.offset);
      } catch {
        // Fall through.
      }
    }
  }

  // 4) posAtCoords only when it visually matches the click (no imprecise fallback).
  const rough = view.posAtCoords({ x: clientX, y: clientY });
  if (rough !== null) {
    const box = view.coordsAtPos(rough);
    if (clickPosMatchesPoint(clientX, clientY, box, 40, 120)) {
      return rough;
    }
  }
  return null;
}

/**
 * Logical doc line for the cm-line under `clientY` (covers all soft-wrap rows).
 */
function docLineRangeFromDom(
  view: EditorView,
  clientY: number,
): { from: number; to: number } | null {
  const lineEl = cmLineAtClientY(view.contentDOM, clientY);
  if (!lineEl) {
    return null;
  }
  try {
    const text = firstTextNode(lineEl);
    const from = text
      ? view.posAtDOM(text, 0)
      : view.posAtDOM(lineEl, 0);
    const line = view.state.doc.lineAt(from);
    return { from: line.from, to: line.to };
  } catch {
    return null;
  }
}

function firstTextNode(root: Node): Text | null {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const node = walker.nextNode();
  return node instanceof Text ? node : null;
}

/**
 * WebKit/Chrome caret APIs mapped into the document, rejected when far from the click.
 */
function posFromNativeCaretPoint(
  view: EditorView,
  clientX: number,
  clientY: number,
): number | null {
  const caret = nativeCaretFromPoint(clientX, clientY);
  if (!caret || !view.contentDOM.contains(caret.node)) {
    return null;
  }
  try {
    const docPos = view.posAtDOM(caret.node, caret.offset);
    const box =
      view.coordsAtPos(docPos) ?? view.coordsAtPos(Math.max(0, docPos - 1));
    if (!clickPosMatchesPoint(clientX, clientY, box, 40, 120)) {
      return null;
    }
    return docPos;
  } catch {
    return null;
  }
}

/**
 * Finds the soft-wrapped CM line whose vertical band contains `clientY`.
 */
function cmLineAtClientY(
  content: HTMLElement,
  clientY: number,
): HTMLElement | null {
  const lines = content.querySelectorAll(".cm-line");
  let best: HTMLElement | null = null;
  let bestDist = Infinity;
  for (const line of lines) {
    if (!(line instanceof HTMLElement)) {
      continue;
    }
    const box = line.getBoundingClientRect();
    if (clientY >= box.top && clientY <= box.bottom) {
      return line;
    }
    const mid = (box.top + box.bottom) / 2;
    const dist = Math.abs(mid - clientY);
    if (dist < bestDist) {
      bestDist = dist;
      best = line;
    }
  }
  return best;
}
