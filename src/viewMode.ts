import { filenameReservePx } from "./filenameLayout";
import {
  bindPageLayout,
  verticalOriginPaddingPx,
  type VerticalPaddingPx,
} from "./pageLayout";
import { fontSizeScale, type FontSize } from "./settings";
import {
  bindTypewriterScroll,
  textareaTypewriterTarget,
  type TypewriterTarget,
} from "./typewriter";

type LayoutHost = {
  layoutElement: HTMLElement;
  typewriter?: TypewriterTarget;
};

export type ViewMode = "normal" | "typewriter";

const DEFAULT_VIEW_MODE: ViewMode = "typewriter";

/**
 * Returns vertical textarea padding for the given view mode.
 */
export function verticalPaddingPx(
  mode: ViewMode,
  editorHeightPx: number,
  lineHeightPx: number,
  filenameHeightPx?: number,
): VerticalPaddingPx {
  if (mode === "typewriter") {
    const originPx = verticalOriginPaddingPx(editorHeightPx, lineHeightPx);
    return { top: originPx, bottom: originPx };
  }
  return {
    top: lineHeightPx / 2 + filenameReservePx(lineHeightPx, filenameHeightPx),
    bottom: 0,
  };
}

export type ViewModeBinding = {
  getViewMode: () => ViewMode;
  setViewMode: (mode: ViewMode) => void;
  setFontSize: (size: FontSize) => void;
  getHost: () => LayoutHost;
  setHost: (host: LayoutHost) => void;
  setFilenameHeight: (heightPx: number) => void;
  onHostChange: (listener: () => void) => () => void;
  onLayoutChange: (listener: () => void) => () => void;
  disconnect: () => void;
};

/**
 * Binds page layout and typewriter scroll to a textarea.
 */
export function textareaLayoutHost(textarea: HTMLTextAreaElement): LayoutHost {
  return {
    layoutElement: textarea,
    typewriter: textareaTypewriterTarget(textarea),
  };
}

/**
 * Applies view-mode padding and binds typewriter scroll only in typewriter mode.
 */
export function bindViewMode(initialHost: LayoutHost): ViewModeBinding {
  let mode: ViewMode = DEFAULT_VIEW_MODE;
  let fontSize: FontSize = "l";
  let filenameHeightPx = 0;
  let host = initialHost;
  const hostListeners = new Set<() => void>();
  const layoutListeners = new Set<() => void>();
  const padding = (
    editorHeightPx: number,
    lineHeightPx: number,
  ): VerticalPaddingPx =>
    verticalPaddingPx(
      mode,
      editorHeightPx,
      lineHeightPx,
      filenameHeightPx > 0 ? filenameHeightPx : undefined,
    );
  const bindLayout = () =>
    bindPageLayout(host.layoutElement, padding, () => fontSizeScale(fontSize));
  let layout = bindLayout();
  let unbindTypewriter: (() => void) | undefined;

  const syncTypewriter = (): void => {
    unbindTypewriter?.();
    unbindTypewriter =
      mode === "typewriter" && host.typewriter
        ? bindTypewriterScroll(host.typewriter)
        : undefined;
  };

  const refreshLayout = (): void => {
    layout.apply();
    for (const listener of layoutListeners) {
      listener();
    }
  };

  syncTypewriter();

  return {
    getViewMode: () => mode,
    setViewMode: (next: ViewMode): void => {
      if (next === mode) {
        return;
      }
      mode = next;
      refreshLayout();
      syncTypewriter();
    },
    setFontSize: (next: FontSize): void => {
      if (next === fontSize) {
        return;
      }
      fontSize = next;
      refreshLayout();
    },
    setFilenameHeight: (heightPx: number): void => {
      if (heightPx === filenameHeightPx) {
        return;
      }
      filenameHeightPx = heightPx;
      refreshLayout();
    },
    getHost: () => host,
    setHost: (next: LayoutHost): void => {
      layout.disconnect();
      host = next;
      layout = bindLayout();
      syncTypewriter();
      for (const listener of hostListeners) {
        listener();
      }
    },
    onHostChange: (listener: () => void): (() => void) => {
      hostListeners.add(listener);
      return () => {
        hostListeners.delete(listener);
      };
    },
    onLayoutChange: (listener: () => void): (() => void) => {
      layoutListeners.add(listener);
      return () => {
        layoutListeners.delete(listener);
      };
    },
    disconnect: (): void => {
      unbindTypewriter?.();
      layout.disconnect();
      hostListeners.clear();
      layoutListeners.clear();
    },
  };
}
