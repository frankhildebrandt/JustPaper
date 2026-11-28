import { bindProjectTagIndex, PROJECT_TAG_WATCH_DELAY_MS } from "../projectTagIndex";
import { relativeFromRoot } from "../projectPath";
import { readDiskSnapshot } from "./diskText";
import type { EditorBuffer } from "./editorBuffer";
import type { FileSystemPort } from "./ports";
import type { ProjectQueries } from "./projectQueries";
import type { SessionStore } from "./sessionStore";

export type TagIndexSync = {
  tagsFor: (relativePath: string) => string[];
  indexOpenFile: () => void;
  sync: () => void;
  disconnect: () => void;
};

type TagIndexSyncDeps = {
  store: SessionStore;
  fs: FileSystemPort;
  queries: ProjectQueries;
  buffer: EditorBuffer;
};

/**
 * Keeps the project tag index on the current project (or Typst graph) and
 * feeds it the open file's unsaved text.
 */
export function bindTagIndexSync(deps: TagIndexSyncDeps): TagIndexSync {
  const { store, fs, queries, buffer } = deps;
  const tagIndex = bindProjectTagIndex({
    readNotes: () => queries.readNotes(),
    readFile: async (path) => (await readDiskSnapshot(fs, path))?.text ?? null,
    startWatch: async (root, onEvent) => {
      try {
        return await fs.watch(root, { delayMs: PROJECT_TAG_WATCH_DELAY_MS, recursive: true }, onEvent);
      } catch {
        return () => undefined;
      }
    },
  });

  const indexOpenFile = (): void => {
    const { projectRoot, path } = store.get();
    if (projectRoot === null || path === null) {
      return;
    }
    const relative = relativeFromRoot(projectRoot, path);
    if (relative !== undefined) {
      tagIndex.setFile(relative, buffer.text());
    }
  };

  const followTypstGraph = (root: string): void => {
    void queries.listTypstGraph().then((files) => {
      const session = store.get();
      if (session.projectRoot !== root || session.typstMain === null) {
        return;
      }
      tagIndex.follow(root, files);
      indexOpenFile();
    }).catch(() => undefined);
  };

  const sync = (): void => {
    const { projectRoot, typstMain } = store.get();
    if (projectRoot === null) {
      tagIndex.follow(null);
    } else if (typstMain !== null) {
      followTypstGraph(projectRoot);
    } else {
      tagIndex.follow(projectRoot);
      indexOpenFile();
    }
  };

  return {
    tagsFor: tagIndex.tagsFor,
    indexOpenFile,
    sync,
    disconnect: tagIndex.disconnect,
  };
}
