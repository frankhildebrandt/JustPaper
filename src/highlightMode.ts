import { isModifierKey } from "./editorEvents";

export type HighlightMode = "none" | "line" | "sentence" | "paragraph" | "headline";

type HighlightModeBinding = {
  setHighlightMode: (mode: HighlightMode) => void;
  disconnect: () => void;
};

type HighlightSurface = {
  setHighlightMode: (mode: HighlightMode) => void;
  onWheel: (listener: () => void) => () => void;
};

/**
 * Dims text outside the caret's focus range. Scrolling with the wheel lifts
 * the dimming for reading until the next key press or click.
 */
export function bindHighlightMode(surface: HighlightSurface): HighlightModeBinding {
  let mode: HighlightMode = "none";
  let suspended = false;

  const setSuspended = (next: boolean): void => {
    if (mode === "none" || suspended === next) return;
    suspended = next;
    surface.setHighlightMode(suspended ? "none" : mode);
  };
  const resume = (): void => setSuspended(false);
  const onKeyDown = (event: KeyboardEvent): void => {
    if (!isModifierKey(event.key)) resume();
  };

  document.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("click", resume, true);
  const stopWheel = surface.onWheel(() => setSuspended(true));

  return {
    setHighlightMode(next) {
      mode = next;
      suspended = false;
      surface.setHighlightMode(mode);
    },
    disconnect() {
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("click", resume, true);
      stopWheel();
    },
  };
}
