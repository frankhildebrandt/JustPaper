import { normalizeFsPath } from "../projectPath";
import { DocumentMissingError } from "./errors";
import { createWriteQueue, type WriteQueue } from "./writeQueue";
import type {
  ConflictChoice,
  DocumentPorts,
  FileInfo,
  FileLockPort,
  FileSystemPort,
  SaveChoice,
  WatchEventKind,
} from "./ports";
import type { DocumentContent } from "./types";

type FakeFile = { text: string; ino: number; mode: number; symlink?: boolean };

type FakeFileSystem = FileSystemPort & {
  files: Map<string, FakeFile>;
  writes: string[];
  emit: (path: string) => void;
  /** Reports `paths`, of which the first one says which folder it is about. */
  report: (paths: string[], kind: WatchEventKind) => void;
  failWatch: boolean;
  caseInsensitive: boolean;
  gate: (path: string) => { release: () => void };
  /** Holds the next read of `path`, which then returns the text from before the wait. */
  gateRead: (path: string) => { release: () => void };
};

/**
 * In-memory file system with inode numbers, watch events, and gated writes for race tests.
 */
export function createFakeFileSystem(
  initial: Record<string, string> = {},
): FakeFileSystem {
  const files = new Map<string, FakeFile>();
  const watchers = new Set<{
    path: string;
    recursive: boolean;
    onEvent: (paths: string[], kind: WatchEventKind) => void;
  }>();
  const gates = new Map<string, Promise<void>>();
  const readGates = new Map<string, Promise<void>>();
  let nextIno = 1;
  for (const [path, text] of Object.entries(initial)) {
    files.set(path, { text, ino: nextIno++, mode: 0o100644 });
  }
  const key = (path: string): string | undefined => {
    if (files.has(path)) {
      return path;
    }
    if (!fs.caseInsensitive) {
      return undefined;
    }
    return [...files.keys()].find((candidate) => candidate.toLowerCase() === path.toLowerCase());
  };
  const report = (paths: string[], kind: WatchEventKind): void => {
    const path = normalizeFsPath(paths[0]);
    for (const watcher of watchers) {
      const dir = path.slice(0, path.lastIndexOf("/"));
      if (dir === watcher.path || (watcher.recursive && path.startsWith(`${watcher.path}/`))) {
        watcher.onEvent(paths, kind);
      }
    }
  };
  const notify = (path: string): void => report([path], "changed");
  const fs: FakeFileSystem = {
    files,
    writes: [],
    failWatch: false,
    caseInsensitive: false,
    emit: notify,
    report,
    gate: (path) => {
      let release = (): void => undefined;
      gates.set(path, new Promise<void>((resolve) => {
        release = () => {
          gates.delete(path);
          resolve();
        };
      }));
      return { release };
    },
    gateRead: (path) => {
      let release = (): void => undefined;
      readGates.set(path, new Promise<void>((resolve) => {
        release = resolve;
      }));
      return { release: () => release() };
    },
    readText: async (path) => {
      const found = key(path);
      if (found === undefined) {
        throw new DocumentMissingError();
      }
      const { text } = files.get(found)!;
      const gate = readGates.get(path);
      readGates.delete(path);
      await gate;
      return text;
    },
    writeText: async (path, text, mode) => {
      await gates.get(path);
      const found = key(path) ?? path;
      const previous = files.get(found);
      files.set(found, {
        text,
        ino: previous?.ino ?? nextIno++,
        mode: mode ?? previous?.mode ?? 0o100644,
        symlink: previous?.symlink,
      });
      fs.writes.push(path);
      notify(found);
    },
    createFile: async (path) => {
      if (key(path) === undefined) {
        await fs.writeText(path, "");
      }
    },
    exists: async (path) => key(path) !== undefined,
    isThere: async (path) => key(path) !== undefined,
    lstat: async (path): Promise<FileInfo> => {
      const found = key(path);
      if (found === undefined) {
        throw new Error(`ENOENT ${path}`);
      }
      const file = files.get(found)!;
      return { isSymlink: file.symlink === true, ino: file.ino, dev: 1, mode: file.mode };
    },
    mkdir: async () => undefined,
    rename: async (from, to) => {
      const source = key(from);
      if (source === undefined) {
        throw new Error(`ENOENT ${from}`);
      }
      const file = files.get(source)!;
      files.delete(source);
      const target = key(to);
      if (target !== undefined) {
        files.delete(target);
      }
      files.set(to, file);
      notify(to);
    },
    watch: async (path, options, onEvent) => {
      if (fs.failWatch) {
        throw new Error("watch unavailable");
      }
      const watcher = { path, recursive: options.recursive === true, onEvent };
      watchers.add(watcher);
      return () => {
        watchers.delete(watcher);
      };
    },
  };
  return fs;
}

/**
 * Lock that windows share by being given the same one.
 */
function createFakeFileLock(): FileLockPort {
  const turns = new Map<string, WriteQueue>();
  return {
    run: (path, task) => {
      const queue = turns.get(path) ?? createWriteQueue();
      turns.set(path, queue);
      return queue.run(task);
    },
  };
}

type FakeDialogs = DocumentPorts["dialogs"] & {
  errors: string[];
  saveChoice: SaveChoice;
  missingChoice: SaveChoice;
  missingAsked: string[];
  conflictChoice: ConflictChoice;
  conflictsAsked: string[];
  nextPick: string | null;
};

/**
 * Scripted dialogs that record errors and answer questions with preset choices.
 */
function createFakeDialogs(): FakeDialogs {
  const dialogs: FakeDialogs = {
    errors: [],
    saveChoice: "discard",
    missingChoice: "discard",
    missingAsked: [],
    conflictChoice: "keep",
    conflictsAsked: [],
    nextPick: null,
    showError: async (text) => {
      dialogs.errors.push(text);
    },
    askSaveChanges: async () => dialogs.saveChoice,
    askSaveMissing: async (name) => {
      dialogs.missingAsked.push(name);
      return dialogs.missingChoice;
    },
    askReloadExternalChange: async (name) => {
      dialogs.conflictsAsked.push(name);
      return dialogs.conflictChoice;
    },
    pickFile: async () => dialogs.nextPick,
    pickFolder: async () => dialogs.nextPick,
    pickSavePath: async () => dialogs.nextPick,
  };
  return dialogs;
}

export type FakePorts = DocumentPorts & {
  fs: FakeFileSystem;
  dialogs: FakeDialogs;
  opened: string[];
  revealed: string[];
  storageData: Map<string, string>;
  close: () => Promise<boolean>;
  projectFiles: string[];
  projectAssets: string[];
  projectError: Error | null;
};

/**
 * Builds a full set of fake ports around an in-memory file system.
 */
export function createFakePorts(initial: Record<string, string> = {}): FakePorts {
  const storageData = new Map<string, string>();
  let closeHandler: () => Promise<boolean> = async () => true;
  const ports: FakePorts = {
    fs: createFakeFileSystem(initial),
    fileLock: createFakeFileLock(),
    dialogs: createFakeDialogs(),
    opened: [],
    revealed: [],
    storageData,
    projectFiles: [],
    projectAssets: [],
    projectError: null,
    close: () => closeHandler(),
    project: {
      listFiles: async () => {
        if (ports.projectError !== null) {
          throw ports.projectError;
        }
        return ports.projectFiles;
      },
      listAssets: async () => ports.projectAssets,
      readNotes: async () => [],
      search: async () => [],
    },
    opener: {
      openPath: async (path) => {
        ports.opened.push(path);
      },
      revealPath: async (path) => {
        ports.revealed.push(path);
      },
    },
    storage: {
      getItem: (key) => storageData.get(key) ?? null,
      setItem: (key, value) => {
        storageData.set(key, value);
      },
    },
    window: {
      onCloseRequested: async (mayClose) => {
        closeHandler = mayClose;
        return () => {
          closeHandler = async () => true;
        };
      },
    },
  };
  return ports;
}

export type FakeContent = DocumentContent & {
  type: (text: string) => void;
};

/**
 * Minimal editor stand-in that fires change listeners when the user types.
 */
export function createFakeContent(): FakeContent {
  let text = "";
  let caret = 0;
  const changeListeners = new Set<() => void>();
  const caretListeners = new Set<() => void>();
  return {
    getText: () => text,
    setText: (next) => {
      text = next;
      caret = Math.min(caret, next.length);
    },
    getCaretOffset: () => caret,
    setCaretOffset: (offset) => {
      caret = offset;
      for (const listener of caretListeners) listener();
    },
    revealCaret: () => undefined,
    focus: () => undefined,
    onChange: (listener) => {
      changeListeners.add(listener);
      return () => changeListeners.delete(listener);
    },
    onCaretOrDoc: (listener) => {
      caretListeners.add(listener);
      return () => caretListeners.delete(listener);
    },
    type: (next) => {
      text = next;
      for (const listener of caretListeners) listener();
      for (const listener of changeListeners) {
        listener();
      }
    },
  };
}
