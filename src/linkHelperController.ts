import { fuzzyMatch } from "./fuzzyMatch";
import type { LinkHelperAnchor, LinkHelperBinding } from "./linkHelper";
import { openWikiQuery, type OpenWikiQuery } from "./openWikiQuery";
import type { PaperEditor } from "./markdown/editor";
import { wikiTargetFor } from "./wikiLink";

const LINK_HELPER_LIMIT = 10;

type LinkHelperControllerDeps = {
  editor: Pick<
    PaperEditor,
    "kind" | "isReading" | "isSelectionEmpty" | "getDocument" | "getCaretOffset" | "replaceRange"
  >;
  hasProject: () => boolean;
  /** Project-relative path of the open note, which decides between equal names. */
  currentPath: () => string | undefined;
  listFiles: () => Promise<string[]>;
  anchor: () => LinkHelperAnchor;
  createView: (onPick: (path: string) => void) => LinkHelperBinding;
};

type LinkHelperController = {
  sync: () => void;
  handleKey: (key: string) => boolean;
  forgetFiles: () => void;
};

/**
 * Drives the `[[` completion popup: opens on an unfinished wiki link in a
 * Markdown document of a project, filters project files fuzzily, and inserts the pick.
 * Escape dismisses the popup until the caret leaves that link; the project
 * file list is cached until `forgetFiles`.
 */
export function bindLinkHelperController(deps: LinkHelperControllerDeps): LinkHelperController {
  const { editor } = deps;
  let files: Promise<string[]> | undefined;
  let current: OpenWikiQuery | undefined;
  let offered: readonly string[] = [];
  let dismissedFrom: number | undefined;

  const close = (): void => {
    view.hide();
    current = undefined;
    dismissedFrom = undefined;
  };

  const queryAtCaret = (): OpenWikiQuery | undefined => {
    if (
      editor.kind() !== "markdown" ||
      editor.isReading() ||
      !deps.hasProject() ||
      !editor.isSelectionEmpty()
    )
      return undefined;
    return openWikiQuery(editor.getDocument(), editor.getCaretOffset());
  };

  const matchesCurrent = (open: OpenWikiQuery): boolean =>
    current?.from === open.from && current.query === open.query;

  const pick = (path: string): boolean => {
    // A click can arrive between an edit or mode switch and the next frame.
    const open = queryAtCaret();
    const valid = open && matchesCurrent(open);
    close();
    if (!valid) return false;
    editor.replaceRange(open.from, editor.getCaretOffset(), `[[${wikiTargetFor(path, offered, deps.currentPath())}]]`);
    return true;
  };

  const view = deps.createView(pick);

  // Cache the in-flight request too. A late failure from a previous project
  // must not evict the current project's file list.
  const loadFiles = (): Promise<string[]> => {
    if (files) return files;
    const pending = deps.listFiles().catch(() => {
      if (files === pending) files = undefined;
      return [];
    });
    files = pending;
    return pending;
  };

  const sync = (): void => {
    const open = queryAtCaret();
    if (!open) {
      close();
      return;
    }
    if (dismissedFrom === open.from) return;
    dismissedFrom = undefined;
    if (matchesCurrent(open) && view.isOpen()) {
      view.position(deps.anchor());
      return;
    }
    view.hide();
    current = open;
    void loadFiles().then((available) => {
      if (current !== open) return;
      offered = available;
      view.show(fuzzyMatch(available, open.query).slice(0, LINK_HELPER_LIMIT), deps.anchor());
    });
  };

  const handleKey = (key: string): boolean => {
    if (!view.isOpen()) {
      return false;
    }
    switch (key) {
      case "Escape":
        dismissedFrom = current?.from;
        current = undefined;
        view.hide();
        return true;
      case "ArrowDown":
      case "ArrowUp":
        view.moveActive(key === "ArrowDown" ? 1 : -1);
        return true;
      case "Enter": {
        const item = view.activeItem();
        return item !== undefined && pick(item);
      }
      default:
        return false;
    }
  };

  return {
    sync,
    handleKey,
    forgetFiles: () => {
      files = undefined;
      close();
    },
  };
}
