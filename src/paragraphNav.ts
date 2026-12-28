import { indexAtCaret, type SourceRange, paragraphRanges } from "./highlightRange";

const TICK_HEIGHT_PX = 2;
const TICK_STRIDE_PX = 10;
const TICK_INSET_PX = 12;

type Tick = {
  /** The paragraph that the tick stands for. */
  index: number;
  topPx: number;
};

/**
 * Places one tick for each of `count` paragraphs, centered in the view. When
 * they do not fit, only as many as do are left, spread evenly over the text.
 */
export function visibleTicks(count: number, viewHeightPx: number): Tick[] {
  const roomPx = viewHeightPx - 2 * TICK_INSET_PX - TICK_HEIGHT_PX;
  const shown = Math.min(count, Math.max(0, Math.floor(roomPx / TICK_STRIDE_PX)) + 1);
  const step = (count - 1) / Math.max(1, shown - 1);
  const top = (viewHeightPx - TICK_HEIGHT_PX - (shown - 1) * TICK_STRIDE_PX) / 2;
  return Array.from({ length: shown }, (_, tick) => ({
    index: Math.round(tick * step),
    topPx: top + tick * TICK_STRIDE_PX,
  }));
}

type ParagraphNavSurface = {
  getDocument: () => string;
  getCaretOffset: () => number;
  setCaretOffset: (offset: number) => void;
  offsetAtClientPoint: (clientX: number, clientY: number) => number | undefined;
  scrollElement: HTMLElement;
  onScroll: (listener: () => void) => () => void;
  revealCaret: () => void;
  focus: () => void;
  onCaretOrDoc: (listener: () => void) => () => void;
};

type ParagraphNavBinding = {
  setEnabled: (enabled: boolean) => void;
  disconnect: () => void;
};

/**
 * Renders equally spaced paragraph ticks in `host` and jumps the caret
 * to a paragraph start on click. The last tick up to the current paragraph is
 * highlighted; user scrolling makes that the paragraph under the pointer
 * without moving the caret.
 */
export function bindParagraphNav(
  host: HTMLElement,
  surface: ParagraphNavSurface,
): ParagraphNavBinding {
  let enabled = false;
  let pointerY: number | undefined;
  let pointerOffset: number | undefined;
  let followPointer = false;
  let lastSource: string | undefined;
  let ranges: SourceRange[] = [];
  let paintedHeight = -1;
  let paintedCount = -1;
  let paintedTick = -1;
  let ticks: Tick[] = [];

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
      paintedCount = -1;
      host.hidden = true;
      host.replaceChildren();
      return;
    }

    host.hidden = false;
    const spans = paragraphs();
    host.classList.toggle("is-single", spans.length < 2);
    const height = host.clientHeight;
    if (paintedHeight !== height || paintedCount !== spans.length) {
      paintedHeight = height;
      paintedCount = spans.length;
      paintedTick = -1;
      ticks = visibleTicks(spans.length, height);
      host.replaceChildren(...ticks.map(tickButton));
    }
    const current = indexAtCaret(spans, pointerOffset ?? surface.getCaretOffset());
    const active = ticks.filter(({ index }) => index <= current).length - 1;
    if (paintedTick !== active) {
      host.children[paintedTick]?.classList.remove("is-active");
      host.children[active].classList.add("is-active");
      paintedTick = active;
    }
  };

  const applyPointerFocus = (): void => {
    if (pointerY === undefined) {
      return;
    }
    const scroller = surface.scrollElement;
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
    const scroller = surface.scrollElement;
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

function tickButton({ index, topPx }: Tick): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "paragraph-tick";
  button.style.top = `${topPx}px`;
  button.style.height = `${TICK_STRIDE_PX}px`;
  button.dataset.index = String(index);
  button.setAttribute("aria-label", `Absatz ${index + 1}`);
  button.tabIndex = -1;
  return button;
}
