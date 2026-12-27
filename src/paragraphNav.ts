import { indexAtCaret, type SourceRange, paragraphRanges } from "./highlightRange";

const DEFAULT_PARAGRAPH_NAV = true;

const TICK_HEIGHT_PX = 2;
const TICK_GAP_PX = 8;
const TICK_INSET_PX = 12;

type TickLayout = {
  count: number;
  viewHeightPx: number;
  tickHeightPx: number;
  gapPx: number;
  insetPx: number;
};

/**
 * Returns the top offset of each equally spaced tick, centered in the view.
 * Overflow compresses the gap evenly; when even touching ticks overflow, the
 * stride shrinks so every tick stays within the insets.
 */
export function tickTopsPx(layout: TickLayout): number[] {
  const { count, viewHeightPx, tickHeightPx, insetPx } = layout;
  if (count <= 0) {
    return [];
  }

  const availablePx = Math.max(0, viewHeightPx - 2 * insetPx);
  const preferredStride = tickHeightPx + layout.gapPx;
  const preferredHeight = tickHeightPx + (count - 1) * preferredStride;
  const compress = count > 1 && preferredHeight > availablePx;
  const stride = compress ? Math.max(0, availablePx - tickHeightPx) / (count - 1) : preferredStride;
  const top = compress ? insetPx : (viewHeightPx - preferredHeight) / 2;
  return Array.from({ length: count }, (_, index) => top + index * stride);
}

type ParagraphNavSurface = {
  getDocument: () => string;
  getCaretOffset: () => number;
  setCaretOffset: (offset: number) => void;
  offsetAtClientPoint: (clientX: number, clientY: number) => number | undefined;
  scrollElement: () => HTMLElement;
  onScroll: (listener: () => void) => () => void;
  revealCaret: () => void;
  focus: () => void;
  onCaretOrDoc: (listener: () => void) => () => void;
};

export type ParagraphNavBinding = {
  isEnabled: () => boolean;
  setEnabled: (enabled: boolean) => void;
  disconnect: () => void;
};

/**
 * Renders equally spaced paragraph ticks in `host` and jumps the caret
 * to a paragraph start on click. User scrolling highlights the paragraph
 * under the pointer without moving the caret.
 */
export function bindParagraphNav(
  host: HTMLElement,
  surface: ParagraphNavSurface,
): ParagraphNavBinding {
  let enabled = DEFAULT_PARAGRAPH_NAV;
  let pointerY: number | undefined;
  let pointerOffset: number | undefined;
  let followPointer = false;
  let lastSource: string | undefined;
  let ranges: SourceRange[] = [];
  let paintedHeight = -1;
  let paintedIndex = -1;

  const paragraphs = (): SourceRange[] => {
    const source = surface.getDocument();
    if (source !== lastSource) {
      lastSource = source;
      ranges = paragraphRanges(source);
    }
    return ranges;
  };

  const paint = (): void => {
    if (!enabled) {
      lastSource = undefined;
      ranges = [];
      host.hidden = true;
      host.replaceChildren();
      return;
    }

    host.hidden = false;
    const spans = paragraphs();
    const active = indexAtCaret(spans, pointerOffset ?? surface.getCaretOffset());
    const height = host.clientHeight;
    if (paintedHeight === height && host.childElementCount === spans.length) {
      if (paintedIndex !== active) {
        host.children[paintedIndex].classList.remove("is-active");
        host.children[active].classList.add("is-active");
        paintedIndex = active;
      }
      return;
    }
    paintedHeight = height;
    paintedIndex = active;
    const tops = tickTopsPx({
      count: spans.length,
      viewHeightPx: height,
      tickHeightPx: TICK_HEIGHT_PX,
      gapPx: TICK_GAP_PX,
      insetPx: TICK_INSET_PX,
    });

    const nodes = tops.map((topPx, index) => {
      const nextTop = tops[index + 1];
      const heightPx = nextTop === undefined ? TICK_HEIGHT_PX + TICK_GAP_PX : nextTop - topPx;
      return tickButton(index, topPx, heightPx, index === active);
    });
    host.replaceChildren(...nodes);
  };

  const applyPointerFocus = (): void => {
    if (pointerY === undefined) {
      return;
    }
    const scroller = surface.scrollElement();
    const rect = scroller.getBoundingClientRect();
    const paddingLeftPx = parseFloat(getComputedStyle(scroller).paddingLeft);
    const x = rect.left + paddingLeftPx + 4;
    const y = Math.min(Math.max(pointerY, rect.top + 1), rect.bottom - 1);
    pointerOffset = surface.offsetAtClientPoint(x, y);
    paint();
  };

  const onHostClick = (event: MouseEvent): void => {
    const button = (event.target as HTMLElement | null)?.closest("button.paragraph-tick");
    if (!(button instanceof HTMLButtonElement)) {
      return;
    }
    event.preventDefault();
    const index = Number(button.dataset.index);
    const range = paragraphs()[index];
    if (!range) {
      return;
    }
    followPointer = false;
    pointerOffset = undefined;
    surface.setCaretOffset(range.from);
    surface.focus();
    surface.revealCaret();
    paint();
  };

  const onPointerMove = (event: PointerEvent): void => {
    pointerY = event.clientY;
  };

  const onWheel = (): void => {
    followPointer = true;
  };

  const onPointerDown = (event: PointerEvent): void => {
    const scroller = surface.scrollElement();
    const rect = scroller.getBoundingClientRect();
    if (
      event.clientX - rect.left >= scroller.clientWidth ||
      event.clientY - rect.top >= scroller.clientHeight
    ) {
      followPointer = true;
    }
  };

  const onScroll = (): void => {
    if (!followPointer) {
      return;
    }
    applyPointerFocus();
  };

  const onCaretOrDoc = (): void => {
    followPointer = false;
    pointerOffset = undefined;
    paint();
  };

  host.addEventListener("click", onHostClick);
  document.addEventListener("pointermove", onPointerMove);
  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("wheel", onWheel, { passive: true, capture: true });
  const stopCaret = surface.onCaretOrDoc(onCaretOrDoc);
  const stopScroll = surface.onScroll(onScroll);
  const observer = new ResizeObserver(paint);
  observer.observe(host);
  paint();

  return {
    isEnabled: () => enabled,
    setEnabled: (next: boolean): void => {
      enabled = next;
      paint();
    },
    disconnect: (): void => {
      observer.disconnect();
      stopCaret();
      stopScroll();
      host.removeEventListener("click", onHostClick);
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("wheel", onWheel, true);
    },
  };
}

function tickButton(
  index: number,
  topPx: number,
  heightPx: number,
  active: boolean,
): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = active ? "paragraph-tick is-active" : "paragraph-tick";
  button.style.top = `${topPx}px`;
  button.style.height = `${Math.max(heightPx, TICK_HEIGHT_PX)}px`;
  button.dataset.index = String(index);
  button.setAttribute("aria-label", `Absatz ${index + 1}`);
  button.tabIndex = -1;
  return button;
}
