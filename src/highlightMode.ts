import { isModifierKey } from "./editorEvents";
import { focusRange } from "./highlightRange";

export type HighlightMode = "none" | "paragraph" | "sentence" | "headline";

export type HighlightModeBinding = {
  getHighlightMode: () => HighlightMode;
  setHighlightMode: (mode: HighlightMode) => void;
  disconnect: () => void;
};

type HighlightSurface = {
  applyHighlightMode: (mode: HighlightMode) => void;
  onCaretOrDoc: (listener: () => void) => () => void;
  onWheel: (listener: () => void) => () => void;
};

/**
 * Dims text outside the caret's focus range via an overlay behind the
 * textarea and matching decorations on the markdown surface.
 */
export function bindHighlightMode(
  textarea: HTMLTextAreaElement,
  overlay: HTMLElement,
  surface: HighlightSurface,
): HighlightModeBinding {
  let mode: HighlightMode = "none";
  let suspended = false;

  const paint = (): void => {
    if (overlay.hidden && (textarea.hidden || suspended || mode === "none")) return;
    paintHighlightOverlay(textarea, overlay, suspended ? "none" : mode);
  };

  const apply = (): void => {
    surface.applyHighlightMode(suspended ? "none" : mode);
    paint();
  };
  const suspend = (): void => {
    if (mode === "none" || suspended) return;
    suspended = true;
    apply();
  };
  const resume = (): void => {
    if (!suspended) return;
    suspended = false;
    apply();
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (!isModifierKey(event.key)) resume();
  };
  const syncScroll = (): void => {
    if (!overlay.hidden) overlay.scrollTop = textarea.scrollTop;
  };

  textarea.addEventListener("scroll", syncScroll);
  document.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("click", resume, true);
  const stopDoc = surface.onCaretOrDoc(paint);
  const stopWheel = surface.onWheel(suspend);
  const observer = new ResizeObserver(paint);
  observer.observe(textarea);
  const hiddenObserver = new MutationObserver(paint);
  hiddenObserver.observe(textarea, { attributes: true, attributeFilter: ["hidden"] });
  paint();

  return {
    getHighlightMode: () => mode,
    setHighlightMode(next) {
      mode = next;
      suspended = false;
      apply();
    },
    disconnect() {
      observer.disconnect();
      hiddenObserver.disconnect();
      textarea.removeEventListener("scroll", syncScroll);
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("click", resume, true);
      stopDoc();
      stopWheel();
    },
  };
}

/**
 * Paints dim/focus spans to match the textarea wrap, or hides the overlay
 * when nothing should be dimmed.
 */
function paintHighlightOverlay(
  textarea: HTMLTextAreaElement,
  overlay: HTMLElement,
  mode: HighlightMode,
): void {
  const source = textarea.value;
  const focus =
    textarea.hidden || mode === "none"
      ? undefined
      : focusRange(source, textarea.selectionEnd, mode);

  if (!focus || (focus.from <= 0 && focus.to >= source.length)) {
    overlay.hidden = true;
    overlay.replaceChildren();
    textarea.classList.remove("is-highlight");
    return;
  }

  textarea.classList.add("is-highlight");
  overlay.hidden = false;
  syncOverlayMetrics(overlay, textarea);

  const nodes: HTMLSpanElement[] = [];
  if (focus.from > 0) {
    nodes.push(textSpan("highlight-dim", source.slice(0, focus.from)));
  }
  nodes.push(textSpan("highlight-focus", source.slice(focus.from, focus.to)));
  if (focus.to < source.length) {
    nodes.push(textSpan("highlight-dim", source.slice(focus.to)));
  }
  overlay.replaceChildren(...nodes);
  overlay.scrollTop = textarea.scrollTop;
}

function textSpan(className: string, text: string): HTMLSpanElement {
  const span = document.createElement("span");
  span.className = className;
  span.textContent = text;
  return span;
}

/**
 * Copies wrap-critical metrics so overlay glyphs sit under the textarea.
 */
function syncOverlayMetrics(overlay: HTMLElement, textarea: HTMLTextAreaElement): void {
  const style = getComputedStyle(textarea);
  overlay.style.font = style.font;
  overlay.style.lineHeight = style.lineHeight;
  overlay.style.letterSpacing = style.letterSpacing;
  overlay.style.tabSize = style.tabSize;
  overlay.style.whiteSpace = style.whiteSpace;
  overlay.style.overflowWrap = style.overflowWrap;
  overlay.style.wordBreak = style.wordBreak;
  overlay.style.paddingTop = style.paddingTop;
  overlay.style.paddingBottom = style.paddingBottom;
  overlay.style.paddingLeft = style.paddingLeft;
  const scrollbarPx = textarea.offsetWidth - textarea.clientWidth;
  overlay.style.paddingRight = `${parseFloat(style.paddingRight) + scrollbarPx}px`;
}
