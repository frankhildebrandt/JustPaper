import type { PaperEditor } from "./markdown/editor";
import { bindTypewriterScroll } from "./typewriter";

export type ViewMode = "normal" | "typewriter";

const TYPEWRITER_CLASS = "is-typewriter";

type ViewModeBinding = {
  setViewMode: (mode: ViewMode) => void;
  disconnect: () => void;
};

type ViewModeSurface = Pick<
  PaperEditor,
  "kind" | "isReading" | "typewriterTarget" | "onSurfaceChange"
>;

/**
 * Keeps the caret line centered in typewriter mode. Source code and reading
 * always use the normal layout, where the text starts at the top.
 * `onLayoutChange` runs whenever the text has moved to its other place, which
 * changes no size and thus tells no observer.
 */
export function bindViewMode(
  root: HTMLElement,
  editor: ViewModeSurface,
  onLayoutChange: () => void,
): ViewModeBinding {
  let mode: ViewMode = "normal";
  let unbindTypewriter: (() => void) | undefined;

  const sync = (): void => {
    const centered = mode === "typewriter" && editor.kind() !== "code" && !editor.isReading();
    if (centered === (unbindTypewriter !== undefined)) {
      return;
    }
    root.classList.toggle(TYPEWRITER_CLASS, centered);
    onLayoutChange();
    unbindTypewriter?.();
    unbindTypewriter = centered ? bindTypewriterScroll(editor.typewriterTarget) : undefined;
  };
  const stopSurface = editor.onSurfaceChange(sync);

  return {
    setViewMode: (next) => {
      mode = next;
      sync();
    },
    disconnect: () => {
      stopSurface();
      unbindTypewriter?.();
    },
  };
}
