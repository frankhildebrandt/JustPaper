import { joinRoot, isSafeProjectRelative, relativeFromRoot } from "../projectPath";
import { searchLines } from "../searchLines";
import { collectTypstProjectFiles, MAX_TYPST_PROJECT_CHARS } from "../typst/includes";
import { isContainedDestination } from "./containment";
import { readDiskSnapshot } from "./diskText";
import type { EditorBuffer } from "./editorBuffer";
import type { FileSystemPort, ProjectIndexPort } from "./ports";
import type { SessionStore } from "./sessionStore";
import type { ProjectNote, SearchHit } from "./types";

const SEARCH_LIMIT = 200;

export type ProjectQueries = {
  listFiles: () => Promise<string[]>;
  listAssets: () => Promise<string[]>;
  readNotes: () => Promise<ProjectNote[]>;
  search: (query: string) => Promise<SearchHit[]>;
  listTypstGraph: () => Promise<string[]>;
};

type ProjectQueryDeps = {
  store: SessionStore;
  fs: FileSystemPort;
  project: ProjectIndexPort;
  buffer: EditorBuffer;
};

/**
 * Answers project questions (files, assets, notes, search). Folder projects ask
 * the native index; Typst projects walk the main document's include graph and
 * read the open file from the editor so unsaved edits count.
 */
export function bindProjectQueries(deps: ProjectQueryDeps): ProjectQueries {
  const { store, fs, project, buffer } = deps;

  const readRelativeNote = async (relative: string): Promise<string | undefined> => {
    const { projectRoot, path } = store.get();
    if (projectRoot === null || !isSafeProjectRelative(relative)) {
      return undefined;
    }
    const absolute = joinRoot(projectRoot, relative);
    if (!(await isContainedDestination(fs, projectRoot, absolute))) {
      return undefined;
    }
    return path === absolute ? buffer.text() : (await readDiskSnapshot(fs, absolute))?.text;
  };

  const listTypstGraph = async (): Promise<string[]> => {
    const { projectRoot, typstMain } = store.get();
    if (projectRoot === null || typstMain === null) {
      return [];
    }
    const mainRelative = relativeFromRoot(projectRoot, typstMain);
    return mainRelative === undefined ? [] : collectTypstProjectFiles(mainRelative, readRelativeNote);
  };

  /**
   * Yields the Typst graph's notes within the shared character budget.
   */
  async function* typstNotes(): AsyncGenerator<ProjectNote> {
    let charsRead = 0;
    for (const relative of await listTypstGraph()) {
      const content = await readRelativeNote(relative);
      if (content === undefined) {
        continue;
      }
      charsRead += content.length;
      if (charsRead > MAX_TYPST_PROJECT_CHARS) {
        throw new Error("Typst project exceeds the content budget");
      }
      yield { path: relative, content };
    }
  }

  const readTypstNotes = async (): Promise<ProjectNote[]> => {
    const notes: ProjectNote[] = [];
    for await (const note of typstNotes()) {
      notes.push(note);
    }
    return notes;
  };

  const searchTypst = async (query: string): Promise<SearchHit[]> => {
    const hits: SearchHit[] = [];
    for await (const note of typstNotes()) {
      for (const hit of searchLines(note.content, query)) {
        hits.push({ path: note.path, line: hit.line, text: hit.text });
        if (hits.length >= SEARCH_LIMIT) {
          return hits;
        }
      }
    }
    return hits;
  };

  /**
   * Runs the Typst or folder variant of a query, or returns `empty` outside a project.
   */
  const byMode = <T>(empty: T, typst: () => Promise<T>, folder: (root: string) => Promise<T>) =>
    async (): Promise<T> => {
      const { projectRoot, typstMain } = store.get();
      if (projectRoot === null) {
        return empty;
      }
      return typstMain === null ? folder(projectRoot) : typst();
    };

  return {
    listFiles: byMode<string[]>([], listTypstGraph, project.listFiles),
    listAssets: async () => {
      const root = store.get().projectRoot;
      return root === null ? [] : project.listAssets(root);
    },
    readNotes: byMode<ProjectNote[]>([], readTypstNotes, project.readNotes),
    search: (query) =>
      byMode<SearchHit[]>(
        [],
        () => searchTypst(query),
        (root) => project.search(root, query),
      )(),
    listTypstGraph,
  };
}
