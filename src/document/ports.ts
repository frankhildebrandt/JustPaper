import type { ProjectNote, SearchHit } from "./types";

export type FileInfo = {
  isSymlink: boolean;
  ino: number | null;
  dev: number | null;
  mode: number | null;
};

type WatchOptions = {
  delayMs: number;
  recursive?: boolean;
};

/**
 * File system access the document layer needs; every path is absolute.
 * `readText` throws `DocumentTooLargeError` above the document size budget and
 * `DocumentMissingError` only when there is certainly no file.
 */
export type FileSystemPort = {
  readText: (path: string) => Promise<string>;
  writeText: (path: string, text: string, mode?: number) => Promise<void>;
  /** Creates an empty file; one that is already there stays as it is. */
  createFile: (path: string) => Promise<void>;
  exists: (path: string) => Promise<boolean>;
  /** Whether a file is seen at `path`; may take long on a drive that is gone. */
  isThere: (path: string) => Promise<boolean>;
  lstat: (path: string) => Promise<FileInfo>;
  /**
   * The new path of a file that was renamed within its folder; null when there is
   * none. While something is at `path`, only the case of its name can be new.
   */
  findRenamed: (path: string, file: FileInfo) => Promise<string | null>;
  mkdir: (path: string) => Promise<void>;
  rename: (from: string, to: string) => Promise<void>;
  watch: (
    path: string,
    options: WatchOptions,
    onEvent: (paths: string[]) => void,
  ) => Promise<() => void>;
};

/**
 * Keeps the windows of the app from working on one file at the same time.
 */
export type FileLockPort = {
  /**
   * Runs `task` while no other window runs one for the same `path`. A task must
   * neither wait for the user nor ask for the lock again.
   */
  run: <T>(path: string, task: () => Promise<T>) => Promise<T>;
};

export type SaveChoice = "save" | "discard" | "cancel";
export type ConflictChoice = "reload" | "keep" | "cancel";
type PickKind = "document" | "typst";

/**
 * User-facing dialogs; implementations own the wording and native widgets.
 */
export type DialogPort = {
  showError: (text: string) => Promise<void>;
  askSaveChanges: () => Promise<SaveChoice>;
  /** Asks about text whose file is gone; "save" means choosing a place for it. */
  askSaveMissing: (fileName: string) => Promise<SaveChoice>;
  /** Asks which version wins; "cancel" leaves both as they are for now. */
  askReloadExternalChange: (fileName: string) => Promise<ConflictChoice>;
  pickFile: (kind: PickKind) => Promise<string | null>;
  pickFolder: () => Promise<string | null>;
  pickSavePath: (defaultPath: string) => Promise<string | null>;
};

export type ProjectIndexPort = {
  listFiles: (root: string) => Promise<string[]>;
  listAssets: (root: string) => Promise<string[]>;
  readNotes: (root: string) => Promise<ProjectNote[]>;
  search: (root: string, query: string) => Promise<SearchHit[]>;
};

export type OpenerPort = {
  openPath: (path: string) => Promise<void>;
  revealPath: (path: string) => Promise<void>;
};

export type KeyValueStore = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
};

export type WindowPort = {
  onCloseRequested: (mayClose: () => Promise<boolean>) => Promise<() => void>;
};

export type DocumentPorts = {
  fs: FileSystemPort;
  fileLock: FileLockPort;
  dialogs: DialogPort;
  project: ProjectIndexPort;
  opener: OpenerPort;
  storage: KeyValueStore;
  window: WindowPort;
};
