import type { DocumentBinding, SearchHit } from "./document";
import { filterByQuery, fuzzyMatchNotes } from "./fuzzyMatch";
import type { PaletteBinding, PaletteItem, PickMode } from "./palette";
import { isTextFile } from "./documentKind";
import { joinRoot, relativeFromRoot } from "./projectPath";
import { recentFileLabels } from "./recentFiles";
import { incomingTypstIncludes, outgoingTypstIncludes } from "./typst/includes";
import { incomingWikiLinks, outgoingWikiLinks } from "./wikiLink";

const NO_PROJECT_TEXT =
  "Kein Projekt geöffnet – über „Datei › Ordner öffnen …“ einen Ordner wählen.";

export type ProjectCommands = {
  quickOpen: () => void;
  findInProject: () => void;
  jumpOutgoing: () => void;
  jumpIncoming: () => void;
  lastOpened: () => void;
};

/**
 * Builds a palette row for a `path:line` hit.
 */
function lineHitItem(hit: SearchHit): PaletteItem {
  const id = `${hit.path}:${hit.line}`;
  return { id, title: id, detail: hit.text.trim() };
}

/**
 * Splits a `path:line` palette id back into its project path and line number.
 */
function parseLineHitId(id: string): { path: string; line: number } {
  const split = id.lastIndexOf(":");
  return { path: id.slice(0, split), line: Number(id.slice(split + 1)) };
}

/**
 * Runs `load` at most once per palette session, so typing filters cached data.
 */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | undefined;
  return () => {
    pending ??= load();
    return pending;
  };
}

function searchable(item: PaletteItem): string {
  return `${item.title} ${item.detail ?? item.id}`;
}

/** Returns the path of the open document within its project. */
export function currentRelative(
  paperDoc: Pick<DocumentBinding, "projectRoot" | "path">,
): string | undefined {
  const root = paperDoc.projectRoot();
  const path = paperDoc.path();
  return root === null || path === null ? undefined : relativeFromRoot(root, path);
}

/**
 * Wires the palette-based project commands (quick open, search, link jumps,
 * recents) to the open document and editor.
 */
export function bindProjectCommands(
  paperDoc: DocumentBinding,
  editor: { getDocument: () => string },
  palette: PaletteBinding,
  openInNewWindow: (path: string, line?: number) => void,
): ProjectCommands {
  /** Opens a project file here, or in a new window when the pick asked for one. */
  const openPicked = (relativePath: string, mode: PickMode, line?: number): void => {
    const root = paperDoc.projectRoot();
    if (mode.newWindow && root !== null) {
      openInNewWindow(joinRoot(root, relativePath), line);
    } else {
      void paperDoc.openProjectFile(relativePath, line);
    }
  };

  const openLineHit = (item: PaletteItem, mode: PickMode): void => {
    const hit = parseLineHitId(item.id);
    openPicked(hit.path, mode, hit.line);
  };

  /**
   * Opens a project palette, or a hint row when no project is open.
   */
  const openProjectPalette = (
    placeholder: string,
    load: (query: string) => Promise<PaletteItem[]>,
    onPick: (item: PaletteItem, mode: PickMode) => void,
  ): void => {
    if (paperDoc.projectRoot() === null) {
      palette.open({
        placeholder,
        emptyText: NO_PROJECT_TEXT,
        load: () => [],
        onPick: () => undefined,
      });
      return;
    }
    palette.open({ placeholder, emptyText: "Keine Treffer", load, onPick });
  };

  /** Offers the files of the project; a Typst project consists of its includes only. */
  const quickOpen = (): void => {
    const files = once(async () => {
      const [notes, assets] = await Promise.all([
        paperDoc.listFiles(),
        paperDoc.typstMain() === null ? paperDoc.listAssets() : [],
      ]);
      return [...notes, ...assets.filter(isTextFile)].map((path) => ({
        path,
        tags: paperDoc.tagsFor(path),
      }));
    });
    openProjectPalette(
      "Datei suchen",
      async (query) =>
        fuzzyMatchNotes(await files(), query).map((hit) => ({
          id: hit.path,
          title: hit.path,
          tags: hit.matchedTags,
        })),
      (item, mode) => openPicked(item.id, mode),
    );
  };

  const findInProject = (): void => {
    openProjectPalette(
      "Im Projekt suchen",
      async (query) => (await paperDoc.search(query)).map(lineHitItem),
      openLineHit,
    );
  };

  const outgoingItems = async (): Promise<PaletteItem[]> => {
    const source = editor.getDocument();
    const from = currentRelative(paperDoc);
    if (paperDoc.typstMain() !== null) {
      return from === undefined
        ? []
        : outgoingTypstIncludes(source, from).map((link) => ({
            id: link.target,
            title: link.target,
            detail: link.path,
          }));
    }
    const [files, assets] = await Promise.all([
      paperDoc.listFiles(),
      paperDoc.listAssets(),
    ]);
    return outgoingWikiLinks(source, files, assets, from).map((link) => ({
      id: link.target,
      title: link.alias ?? link.target,
      detail: link.path,
    }));
  };

  const jumpOutgoing = (): void => {
    const typst = paperDoc.typstMain() !== null;
    const items = once(outgoingItems);
    openProjectPalette(
      typst ? "Includes im Dokument" : "Links im Dokument",
      async (query) => filterByQuery(await items(), query, searchable),
      (item) => {
        void (typst
          ? paperDoc.followTypstInclude(item.id)
          : paperDoc.followWiki(item.id));
      },
    );
  };

  const incomingItems = async (): Promise<PaletteItem[]> => {
    const current = currentRelative(paperDoc);
    if (current === undefined) {
      return [];
    }
    if (paperDoc.typstMain() !== null) {
      const notes = await paperDoc.readNotes();
      return incomingTypstIncludes(current, notes).map(lineHitItem);
    }
    const [files, notes] = await Promise.all([
      paperDoc.listFiles(),
      paperDoc.readNotes(),
    ]);
    return incomingWikiLinks(current, notes, files).map(lineHitItem);
  };

  const jumpIncoming = (): void => {
    const typst = paperDoc.typstMain() !== null;
    const items = once(incomingItems);
    openProjectPalette(
      typst ? "Eingehende Includes" : "Eingehende Links",
      async (query) => filterByQuery(await items(), query, searchable),
      openLineHit,
    );
  };

  const lastOpened = (): void => {
    const paths = paperDoc.recents();
    const labels = recentFileLabels(paths);
    const items = paths.map((path, index) => ({
      id: path,
      title: labels[index] ?? path,
    }));
    palette.open({
      placeholder: "Zuletzt geöffnet",
      emptyText: "Noch keine Dateien geöffnet",
      load: (query) =>
        filterByQuery(items, query, (item) => `${item.title} ${item.id}`),
      onPick: (item, mode) => {
        if (mode.newWindow) {
          openInNewWindow(item.id);
        } else {
          void paperDoc.openRecent(item.id);
        }
      },
    });
  };

  return {
    quickOpen,
    findInProject,
    jumpOutgoing,
    jumpIncoming,
    lastOpened,
  };
}
