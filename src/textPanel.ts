import { button, el } from "./dom";

/** What one helper shows in the panel, as long as no other helper takes its place. */
type PanelArea = {
  show: (heading: readonly Node[], body: readonly Node[]) => void;
  close: () => void;
};

export type TextPanel = {
  /** Sets up a helper; `onLeave` runs when its content goes away, for whatever reason. */
  area: (label: string, onLeave: () => void) => PanelArea;
  isOpen: () => boolean;
  /** Closes the panel, whichever helper has it. */
  close: () => void;
};

/**
 * The panel below the text, shared by all helpers, so only one is open at a
 * time. It takes the focus when a helper opens and passes it on to new content
 * only while it still has it, so it never interrupts someone who went back to
 * writing. New content starts at its top, even if the focus lands further down.
 * The arrow keys walk through its buttons, which Tab skips on macOS by
 * default. Escape closes it.
 */
export function bindTextPanel(root: HTMLElement, onClose: () => void): TextPanel {
  let leave: (() => void) | undefined;

  const close = (): void => {
    if (root.hidden) {
      return;
    }
    leave?.();
    leave = undefined;
    root.hidden = true;
    root.replaceChildren();
    onClose();
  };

  root.addEventListener("keydown", (event) => {
    const next = nextStop(root, event);
    if (event.isComposing || (event.key !== "Escape" && next === undefined)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Escape") {
      close();
    }
    next?.focus();
    (next?.closest("article") ?? next)?.scrollIntoView({ block: "nearest" });
  });

  return {
    isOpen: () => !root.hidden,
    close,
    area: (label, onLeave) => ({
      show: (heading, body) => {
        const isOpening = leave !== onLeave;
        if (isOpening) {
          leave?.();
          leave = onLeave;
          root.setAttribute("aria-label", label);
        }
        const takesFocus = isOpening || root.contains(document.activeElement);
        root.hidden = false;
        root.replaceChildren(
          el("header", { className: "text-panel-header" }, [
            ...heading,
            button("text-panel-close", { className: "text-panel-close", text: "✕", attrs: { "aria-label": "Schließen" } }, close),
          ]),
          el("div", { className: "text-panel-body" }, body),
        );
        if (takesFocus) {
          (stopsIn(root)[0] ?? root).focus({ preventScroll: true });
        }
      },
      close: () => {
        if (leave === onLeave) {
          close();
        }
      },
    }),
  };
}

/** The title a helper puts into its heading. */
export function panelTitle(text: string): HTMLElement {
  return el("h2", { className: "text-panel-title", text });
}

/** Everything the arrow keys stop at. A group of options is one stop, the chosen one. */
function stopsIn(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>("input:not([type=radio]), input:checked, button:not(.text-panel-close)")];
}

/**
 * Left and right go one stop further, up and down to the closest one in the
 * next row. Down from the input in the heading leads to the first stop below it.
 */
function nextStop(root: HTMLElement, { key, target }: KeyboardEvent): HTMLElement | undefined {
  const stops = stopsIn(root);
  const at = stops.findIndex((stop) => stop === target);
  const [behind, inFront] = [stops.slice(at + 1), stops.slice(0, Math.max(at, 0)).reverse()];
  switch (key) {
    case "ArrowRight":
      return movesInText(target, 1) ? undefined : behind[0];
    case "ArrowLeft":
      return movesInText(target, -1) ? undefined : inFront[0];
    case "ArrowDown":
      return target instanceof HTMLInputElement && target.closest(".text-panel-header")
        ? behind.find((stop) => stop.closest(".text-panel-body"))
        : closestInNextRow(target, behind);
    case "ArrowUp":
      return closestInNextRow(target, inFront);
    default:
      return undefined;
  }
}

/** Whether an arrow key still has text to go through in an input, or options in their group. */
function movesInText(target: EventTarget | null, step: 1 | -1): boolean {
  if (!(target instanceof HTMLInputElement)) {
    return false;
  }
  const { type, selectionStart, selectionEnd, value } = target;
  return type === "radio" || selectionStart !== selectionEnd || selectionEnd !== (step === 1 ? value.length : 0);
}

/** Takes the first of `stops` that is not beside `target`, and looks for a closer one in its row. */
function closestInNextRow(target: EventTarget | null, stops: readonly HTMLElement[]): HTMLElement | undefined {
  if (!(target instanceof HTMLElement)) {
    return undefined;
  }
  const from = target.getBoundingClientRect();
  const start = stops.findIndex((stop) => !isBeside(stop.getBoundingClientRect(), from));
  const [first, ...others] = start < 0 ? [] : stops.slice(start);
  const distance = (stop: HTMLElement): number => Math.abs(stop.getBoundingClientRect().left - from.left);
  return others
    .filter((stop) => isBeside(stop.getBoundingClientRect(), first.getBoundingClientRect()))
    .reduce((closest, stop) => (distance(stop) < distance(closest) ? stop : closest), first);
}

function isBeside(a: DOMRect, b: DOMRect): boolean {
  return a.top < b.bottom && a.bottom > b.top;
}
