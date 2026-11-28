import { fuzzyMatch } from "./fuzzyMatch";
import type { LinkHelperAnchor, LinkHelperBinding, LinkHelperItem } from "./linkHelper";
import { completedWikiLink, openWikiQuery, wikiInsertTarget } from "./openWikiQuery";
import type { ParserMode } from "./parserMode";

const LINK_HELPER_LIMIT = 10;

export type LinkHelperEditor = {
  getParserMode: () => ParserMode;
  isSelectionEmpty: () => boolean;
  getDocument: () => string;
  getCaretOffset: () => number;
  replaceRange: (from: number, to: number, text: string) => void;
};

export type LinkHelperControllerDeps = {
  editor: LinkHelperEditor;
  hasProject: () => boolean;
  listFiles: () => Promise<string[]>;
  anchor: () => LinkHelperAnchor;
  createView: (onPick: (item: LinkHelperItem) => void) => LinkHelperBinding;
};

export type LinkHelperController = {
  sync: () => void;
  handleKey: (key: string) => boolean;
  forgetFiles: () => void;
};

/**
 * Drives the `[[` completion popup: opens on an unfinished wiki link in a
 * Markdown project, filters project files fuzzily, and inserts the pick.
 * Escape dismisses the popup until the caret leaves that link; the project
 * file list is cached until `forgetFiles`.
 */
export function bindLinkHelperController(deps: LinkHelperControllerDeps): LinkHelperController {
  const { editor } = deps;
  let files: string[] | null = null;
  let from: number | undefined;
  let query: string | undefined;
  let active = 0;
  let request = 0;
  let dismissedFrom: number | undefined;

  const close = (): void => {
    view.hide();
    from = undefined;
    dismissedFrom = undefined;
  };

  const pick = (item: LinkHelperItem): void => {
    if (from === undefined) {
      return;
    }
    const start = from;
    close();
    editor.replaceRange(start, editor.getCaretOffset(), completedWikiLink(wikiInsertTarget(item.id)));
  };

  const view = deps.createView(pick);

  const loadFiles = async (): Promise<string[]> => {
    if (files === null) {
      files = await deps.listFiles().catch(() => []);
    }
    return files;
  };

  const show = (openFrom: number, openQuery: string): void => {
    const my = ++request;
    void loadFiles().then((available) => {
      if (my !== request || from !== openFrom) {
        return;
      }
      const paths = fuzzyMatch(available, openQuery).slice(0, LINK_HELPER_LIMIT);
      view.show({
        items: paths.map((path) => ({ id: path, title: path })),
        active,
        anchor: deps.anchor(),
      });
    });
  };

  const sync = (): void => {
    if (editor.getParserMode() !== "markdownEdit" || !deps.hasProject() || !editor.isSelectionEmpty()) {
      close();
      return;
    }
    const open = openWikiQuery(editor.getDocument(), editor.getCaretOffset());
    if (!open) {
      close();
      return;
    }
    if (dismissedFrom === open.from) {
      view.hide();
      from = open.from;
      return;
    }
    if (from !== open.from || query !== open.query) {
      active = 0;
    }
    from = open.from;
    query = open.query;
    show(open.from, open.query);
  };

  const handleKey = (key: string): boolean => {
    if (!view.isOpen()) {
      return false;
    }
    switch (key) {
      case "Escape":
        dismissedFrom = from;
        view.hide();
        return true;
      case "ArrowDown":
        active = view.setActive(active + 1);
        return true;
      case "ArrowUp":
        active = view.setActive(active - 1);
        return true;
      case "Enter": {
        const item = view.activeItem();
        if (item) {
          pick(item);
        }
        return item !== undefined;
      }
      default:
        return false;
    }
  };

  return {
    sync,
    handleKey,
    forgetFiles: () => {
      files = null;
    },
  };
}
