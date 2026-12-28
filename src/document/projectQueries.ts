import { isSafeProjectRelative, isSamePath, joinRoot, relativeFromRoot } from "../projectPath";
import { SEARCH_LIMIT, searchLines } from "../searchLines";
import { walkTypstProject } from "../typst/includes";
import { isContainedDestination } from "./containment";
import { readDiskSnapshot } from "./diskText";
import type { EditorBuffer } from "./editorBuffer";
import type { FileSystemPort, ProjectIndexPort } from "./ports";
import type { SessionStore } from "./sessionStore";
import type { ProjectNote, SearchHit } from "./types";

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

  async function* typstFiles() {
    const { projectRoot, typstMain } = store.get();
    if (projectRoot === null || typstMain === null) return;
    const main = relativeFromRoot(projectRoot, typstMain);
    if (main === undefined) return;
    yield* walkTypstProject(main, async (relative) => {
      if (!isSafeProjectRelative(relative)) return undefined;
      const absolute = joinRoot(projectRoot, relative);
      if (!(await isContainedDestination(fs, projectRoot, absolute))) return undefined;
      const { path } = store.get();
      return path !== null && isSamePath(path, absolute)
        ? buffer.text()
        : (await readDiskSnapshot(fs, absolute))?.text;
    });
  }

  const listTypstGraph = async (): Promise<string[]> => {
    const files: string[] = [];
    for await (const file of typstFiles()) files.push(file.path);
    return files;
  };

  const readTypstNotes = async (): Promise<ProjectNote[]> => {
    const notes: ProjectNote[] = [];
    for await (const { path, content } of typstFiles()) {
      if (content !== undefined) notes.push({ path, content });
    }
    return notes;
  };

  const searchTypst = async (query: string): Promise<SearchHit[]> => {
    const hits: SearchHit[] = [];
    for await (const { path, content } of typstFiles()) {
      if (content === undefined) continue;
      for (const hit of searchLines(content, query)) {
        hits.push({ path, ...hit });
        if (hits.length >= SEARCH_LIMIT) return hits;
      }
    }
    return hits;
  };

  /**
   * Runs the Typst or folder variant of a query, or returns `empty` outside a project.
   */
  const byMode =
    <T>(empty: T, typst: () => Promise<T>, folder: (root: string) => Promise<T>) =>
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
      !query.trim()
        ? Promise.resolve([])
        : byMode<SearchHit[]>(
            [],
            () => searchTypst(query),
            (root) => project.search(root, query),
          )(),
    listTypstGraph,
  };
}
