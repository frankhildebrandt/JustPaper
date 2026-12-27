import { scrollTopToCenterLine } from "./pageLayout";
import {
  coalesceToFrame,
  isModifierKey,
  onTextareaCaret,
} from "./editorEvents";

const MIRROR_STYLES = [
  "font",
  "lineHeight",
  "letterSpacing",
  "wordSpacing",
  "textTransform",
  "textIndent",
  "tabSize",
  "wordBreak",
  "overflowWrap",
  "whiteSpace",
] as const;

/** Match the textarea's font, wrapping and content width for both measurements. */
function textMirror(
  textarea: HTMLTextAreaElement,
  style: CSSStyleDeclaration,
): HTMLDivElement {
  const mirror = document.createElement("div");
  for (const property of MIRROR_STYLES) {
    mirror.style[property] = style[property];
  }
  mirror.style.position = "absolute";
  mirror.style.visibility = "hidden";
  mirror.style.padding = "0";
  const width =
    textarea.clientWidth -
    parseFloat(style.paddingLeft) -
    parseFloat(style.paddingRight);
  mirror.style.width = `${width}px`;
  return mirror;
}

/** Caret line's Y offset from the top of the scrollable content, including padding. */
export function measureCaretTopPx(textarea: HTMLTextAreaElement): number {
  const style = getComputedStyle(textarea);
  const mirror = textMirror(textarea, style);
  const beforeCaret = textarea.value.slice(0, textarea.selectionEnd);
  mirror.textContent = beforeCaret;
  const marker = document.createElement("span");
  marker.textContent = "\u200b";
  mirror.append(marker);
  document.body.append(mirror);
  const lineOffsetPx = marker.offsetTop;
  mirror.remove();

  return parseFloat(style.paddingTop) + lineOffsetPx;
}

/**
 * Returns the document offset whose line sits under `clientY` in the textarea.
 */
export function textareaOffsetAtClientPoint(
  textarea: HTMLTextAreaElement,
  clientY: number,
): number {
  const source = textarea.value;
  if (source.length === 0) {
    return 0;
  }

  const style = getComputedStyle(textarea);
  const mirror = textMirror(textarea, style);
  const rect = textarea.getBoundingClientRect();
  const paddingLeftPx = parseFloat(style.paddingLeft);
  const paddingTopPx = parseFloat(style.paddingTop);
  mirror.style.left = `${rect.left + paddingLeftPx}px`;
  mirror.style.top = `${rect.top + paddingTopPx - textarea.scrollTop}px`;
  const textNode = document.createTextNode(source);
  mirror.append(textNode);
  document.body.append(mirror);
  const range = document.createRange();

  let low = 0;
  let high = source.length;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    range.setStart(textNode, mid);
    range.collapse(true);
    if (range.getBoundingClientRect().top <= clientY) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  mirror.remove();
  return low;
}

export type TypewriterTarget = {
  scrollElement: HTMLElement;
  isFocused: () => boolean;
  measureCaretTopPx: () => number;
  onCaretMoved: (handler: () => void) => () => void;
};

/**
 * Adapts a textarea to the typewriter scroll host. Caret events (input,
 * click, keyup, selectionchange) are coalesced into one handler call per
 * frame so each keystroke measures the caret only once.
 */
export function textareaTypewriterTarget(
  textarea: HTMLTextAreaElement,
): TypewriterTarget {
  return {
    scrollElement: textarea,
    isFocused: () => document.activeElement === textarea,
    measureCaretTopPx: () => measureCaretTopPx(textarea),
    onCaretMoved: (handler: () => void): (() => void) => {
      const coalesced = coalesceToFrame(handler);
      const stop = onTextareaCaret(textarea, coalesced.schedule);
      return () => {
        stop();
        coalesced.cancel();
      };
    },
  };
}

/**
 * Scrolls so the caret line at `caretTopPx` sits on the vertical center.
 */
export function revealCaretLine(
  scrollElement: HTMLElement,
  caretTopPx: number,
): boolean {
  const lineHeightPx = parseFloat(getComputedStyle(scrollElement).lineHeight);
  const next = Math.max(
    0,
    scrollTopToCenterLine(caretTopPx, scrollElement.clientHeight, lineHeightPx),
  );
  if (!Number.isFinite(next) || Math.abs(scrollElement.scrollTop - next) < 1)
    return false;
  scrollElement.scrollTop = next;
  return true;
}

/**
 * Keeps the caret line centered until the user scrolls or clicks, then waits
 * for keyboard input before following again.
 */
export function bindTypewriterScroll(target: TypewriterTarget): () => void {
  let follow = true;
  let ignoreScroll = false;
  const { scrollElement } = target;

  const centerCaretLine = (): void => {
    if (follow && revealCaretLine(scrollElement, target.measureCaretTopPx())) {
      ignoreScroll = true;
    }
  };

  const release = (): void => {
    follow = false;
    ignoreScroll = false;
  };

  const onScroll = (): void => {
    if (!ignoreScroll) follow = false;
    ignoreScroll = false;
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (isModifierKey(event.key)) return;
    if (!follow) {
      follow = true;
      centerCaretLine();
    }
    ignoreScroll = true;
  };

  const onCaretMoved = (): void => {
    if (target.isFocused()) centerCaretLine();
  };

  const unbindCaret = target.onCaretMoved(onCaretMoved);
  const capturing: AddEventListenerOptions = { capture: true };
  scrollElement.addEventListener("wheel", release, {
    passive: true,
    capture: true,
  });
  scrollElement.addEventListener("pointerdown", release, capturing);
  scrollElement.addEventListener("click", release, capturing);
  scrollElement.addEventListener("keydown", onKeyDown, capturing);
  scrollElement.addEventListener("scroll", onScroll);
  const observer = new ResizeObserver(centerCaretLine);
  observer.observe(scrollElement);
  centerCaretLine();

  return () => {
    observer.disconnect();
    unbindCaret();
    scrollElement.removeEventListener("wheel", release, capturing);
    scrollElement.removeEventListener("pointerdown", release, capturing);
    scrollElement.removeEventListener("click", release, capturing);
    scrollElement.removeEventListener("keydown", onKeyDown, capturing);
    scrollElement.removeEventListener("scroll", onScroll);
  };
}
