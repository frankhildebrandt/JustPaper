import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauriRuntime } from "../runtime";

/** A file or folder that this window should show. */
export type Opening = {
  path: string;
  line: number | null;
  isFolder: boolean;
};

type DocumentReport = {
  path: string | null;
  title: string;
  /** Untouched and untitled, so another file may take over the window. */
  blank: boolean;
};

export type AppWindows = {
  /** Whether this is the window that restores the session and checks for updates. */
  isMain: boolean;
  takeOpening: () => Promise<Opening | null>;
  onOpening: (listener: (opening: Opening) => void) => void;
  onFocus: (listener: () => void) => void;
  isFocused: () => Promise<boolean>;
  /** Calls `listener` with the id of a menu entry chosen for this window. */
  onMenuEntry: (listener: (id: string) => void) => void;
  open: (path?: string, line?: number) => void;
  report: (report: DocumentReport) => void;
  isOnlyWindow: () => Promise<boolean>;
  quit: () => void;
};

const MAIN_WINDOW = "main";
const OPENING_EVENT = "justpaper://opening";
const MENU_EVENT = "justpaper://menu";

const browserWindows: AppWindows = {
  isMain: true,
  takeOpening: async () => null,
  onOpening: () => undefined,
  onFocus: (listener) => window.addEventListener("focus", listener),
  isFocused: async () => document.hasFocus(),
  onMenuEntry: () => undefined,
  open: () => undefined,
  report: ({ title }) => {
    document.title = title;
  },
  isOnlyWindow: async () => true,
  quit: () => undefined,
};

function tauriWindows(): AppWindows {
  const current = getCurrentWindow();
  const takeOpening = () => invoke<Opening | null>("take_opening");
  return {
    isMain: current.label === MAIN_WINDOW,
    takeOpening,
    onOpening: (listener) => {
      void current.listen(OPENING_EVENT, async () => {
        const opening = await takeOpening();
        if (opening) listener(opening);
      });
    },
    onFocus: (listener) => {
      void current.onFocusChanged(({ payload: focused }) => {
        if (focused) listener();
      });
    },
    isFocused: () => current.isFocused(),
    onMenuEntry: (listener) => {
      void current.listen<string>(MENU_EVENT, ({ payload: id }) => listener(id));
    },
    open: (path, line) => void invoke("open_window", { path: path ?? null, line: line ?? null }),
    report: (report) => void invoke("report_document", { ...report }),
    isOnlyWindow: () => invoke<boolean>("is_only_window"),
    quit: () => void invoke("quit_app"),
  };
}

/**
 * Connects this window to the other JustPaper windows. Openings are pulled
 * from the native side, so none gets lost while a window is still loading.
 */
export function createAppWindows(): AppWindows {
  return isTauriRuntime() ? tauriWindows() : browserWindows;
}
