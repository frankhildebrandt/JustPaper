import { isModifierKey } from "./editorEvents";

export type TypewriterTarget = {
  scrollElement: HTMLElement;
  isFocused: () => boolean;
  measureCaretTopPx: () => number;
  onCaretMoved: (handler: () => void) => () => void;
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
