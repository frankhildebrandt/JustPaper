import { isModifierKey } from "./editorEvents";

export type TypewriterTarget = {
  scrollElement: HTMLElement;
  contentElement: HTMLElement;
  isFocused: () => boolean;
  measureCaretTopPx: () => number;
  onCaretMoved: (handler: () => void) => () => void;
  /** Reports that parts of the text were drawn or got their real height. */
  onMeasured: (handler: () => void) => () => void;
};

/**
 * Scrolls so the caret line at `caretTopPx` sits on the vertical center.
 */
export function revealCaretLine(
  scrollElement: HTMLElement,
  caretTopPx: number,
): boolean {
  const lineHeightPx = parseFloat(getComputedStyle(scrollElement).lineHeight);
  const centerTopPx = (scrollElement.clientHeight - lineHeightPx) / 2;
  const next = Math.max(0, caretTopPx - centerTopPx);
  if (!Number.isFinite(next) || Math.abs(scrollElement.scrollTop - next) < 1)
    return false;
  scrollElement.scrollTop = next;
  return true;
}

/**
 * Keeps the caret line centered until the user scrolls or clicks, then waits
 * for keyboard input before following again. Only the wheel and the pointer
 * tell of that, as a scroll event also comes when the text wraps anew. The
 * height of text that is not drawn is a guess, so scrolling to the caret line
 * may only get near it; each measurement afterwards brings it closer.
 */
export function bindTypewriterScroll(target: TypewriterTarget): () => void {
  let follow = true;
  const { scrollElement } = target;

  const centerCaretLine = (): void => {
    if (follow) {
      revealCaretLine(scrollElement, target.measureCaretTopPx());
    }
  };

  const release = (): void => {
    follow = false;
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (isModifierKey(event.key)) return;
    if (!follow) {
      follow = true;
      centerCaretLine();
    }
  };

  const onCaretMoved = (): void => {
    if (target.isFocused()) centerCaretLine();
  };

  const unbindCaret = target.onCaretMoved(onCaretMoved);
  const unbindMeasured = target.onMeasured(centerCaretLine);
  const capturing: AddEventListenerOptions = { capture: true };
  scrollElement.addEventListener("wheel", release, {
    passive: true,
    capture: true,
  });
  scrollElement.addEventListener("pointerdown", release, capturing);
  scrollElement.addEventListener("click", release, capturing);
  scrollElement.addEventListener("keydown", onKeyDown, capturing);
  const observer = new ResizeObserver(centerCaretLine);
  observer.observe(scrollElement);
  observer.observe(target.contentElement);
  centerCaretLine();

  return () => {
    observer.disconnect();
    unbindCaret();
    unbindMeasured();
    scrollElement.removeEventListener("wheel", release, capturing);
    scrollElement.removeEventListener("pointerdown", release, capturing);
    scrollElement.removeEventListener("click", release, capturing);
    scrollElement.removeEventListener("keydown", onKeyDown, capturing);
  };
}
