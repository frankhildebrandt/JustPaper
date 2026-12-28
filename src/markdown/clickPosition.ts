import type { EditorView } from "@codemirror/view";
import { nativeCaretFromPoint } from "./caretPoint";
import {
  bestPosOnLineByCoords,
  clickPosMatchesPoint,
  domPosFromGlyphPoint,
} from "./visualPos";

/**
 * Resolves a click to a document position using the visual row under the cursor.
 * Where a line wraps, WebKit's `posAtCoords` often reports the next block. So the
 * native caret comes first, which is usually accurate there, then a search in the
 * line under the pointer, by coordinates and by glyphs. `posAtCoords` comes last.
 */
export function posAtClick(
  view: EditorView,
  clientX: number,
  clientY: number,
): number | null {
  return (
    posFromNativeCaretPoint(view, clientX, clientY) ??
    posFromLineCoords(view, clientX, clientY) ??
    posFromGlyphs(view, clientX, clientY) ??
    posFromEditorCoords(view, clientX, clientY)
  );
}

/**
 * Scans all soft-wrap rows of the line under the pointer with `coordsAtPos`.
 */
function posFromLineCoords(
  view: EditorView,
  clientX: number,
  clientY: number,
): number | undefined {
  const line = docLineRangeFromDom(view, clientY);
  return line
    ? bestPosOnLineByCoords(line.from, line.to, clientX, clientY, (pos) => view.coordsAtPos(pos))
    : undefined;
}

/**
 * Maps the glyph under the pointer into the document, or returns null when its
 * node has no place there.
 */
function posFromGlyphs(
  view: EditorView,
  clientX: number,
  clientY: number,
): number | null {
  const lineEl = cmLineAtClientY(view.contentDOM, clientY);
  const domPos = lineEl && domPosFromGlyphPoint(lineEl, clientX, clientY);
  if (!domPos) {
    return null;
  }
  try {
    return view.posAtDOM(domPos.node, domPos.offset);
  } catch {
    return null;
  }
}

/**
 * CodeMirror's own guess, rejected when far from the click.
 */
function posFromEditorCoords(
  view: EditorView,
  clientX: number,
  clientY: number,
): number | null {
  const pos = view.posAtCoords({ x: clientX, y: clientY });
  return pos !== null && clickPosMatchesPoint(clientX, clientY, view.coordsAtPos(pos), 40, 120) ? pos : null;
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
