import type { DocumentPorts, KeyValueStore } from "./ports";

const unavailable = async (): Promise<never> => {
  throw new Error("file system is unavailable outside Tauri");
};

const memoryStore = (): KeyValueStore => {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
};

/**
 * Inert ports for running the frontend in a plain browser: no file access,
 * silent dialogs that never block, and an empty project.
 */
export function createBrowserPorts(): DocumentPorts {
  return {
    fs: {
      readText: unavailable,
      writeText: unavailable,
      createFile: unavailable,
      exists: async () => false,
      isThere: async () => false,
      lstat: unavailable,
      findRenamed: async () => null,
      mkdir: unavailable,
      rename: unavailable,
      watch: unavailable,
    },
    fileLock: { run: (_path, task) => task() },
    dialogs: {
      showError: async () => undefined,
      askSaveChanges: async () => "discard",
      askSaveMissing: async () => "discard",
      askReloadExternalChange: async () => "keep",
      pickFile: async () => null,
      pickFolder: async () => null,
      pickSavePath: async () => null,
    },
    project: {
      listFiles: async () => [],
      listAssets: async () => [],
      readNotes: async () => [],
      search: async () => [],
    },
    opener: {
      openPath: async () => undefined,
      revealPath: async () => undefined,
    },
    storage: typeof localStorage === "undefined" ? memoryStore() : localStorage,
    window: {
      onCloseRequested: async () => () => undefined,
    },
  };
}
