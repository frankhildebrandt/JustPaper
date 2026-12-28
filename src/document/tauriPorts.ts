import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { message, open, save } from "@tauri-apps/plugin-dialog";
import {
  exists,
  lstat,
  mkdir,
  open as openFile,
  rename,
  watch,
  writeTextFile,
  type FileHandle,
  type WatchEvent,
} from "@tauri-apps/plugin-fs";
import { openPath, revealItemInDir } from "@tauri-apps/plugin-opener";
import { askBeforeLoss, DIALOG_TITLE } from "../askBeforeLoss";
import { dirName } from "../projectPath";
import {
  DocumentMissingError,
  DocumentTooLargeError,
  isAlreadyExists,
  isNotFound,
  MAX_DOCUMENT_BYTES,
} from "./errors";
import { createFileLock } from "./fileLock";
import { messages } from "./messages";
import type {
  ConflictChoice,
  DialogPort,
  DocumentPorts,
  FileLockPort,
  FileSystemPort,
  SaveChoice,
  WatchEventKind,
} from "./ports";

const READ_CHUNK_BYTES = 64 * 1024;
const TYPST_FILTERS = [{ name: "Typst", extensions: ["typ"] }];

/**
 * Waits while macOS asks whether the app may use the folder `path` is in. Goes
 * before every access that can bring up that question, as the file plugin runs
 * on the main thread and the app would hang until the answer. Without
 * permission, that access fails as usual.
 */
const waitForAccess = (path: string): Promise<void> => invoke("wait_for_access", { path });

/**
 * Opens a file for reading, telling a missing one from one that is refused.
 */
async function openForReading(path: string): Promise<FileHandle> {
  await waitForAccess(path);
  try {
    return await openFile(path, { read: true });
  } catch (error) {
    throw isNotFound(error) ? new DocumentMissingError() : error;
  }
}

/**
 * Reads strict UTF-8 text in chunks, failing fast above `MAX_DOCUMENT_BYTES`.
 */
async function readBoundedText(path: string): Promise<string> {
  const file = await openForReading(path);
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const chunks: string[] = [];
  let bytesRead = 0;
  try {
    while (true) {
      const buffer = new Uint8Array(Math.min(READ_CHUNK_BYTES, MAX_DOCUMENT_BYTES - bytesRead + 1));
      const count = await file.read(buffer);
      if (count === null) {
        chunks.push(decoder.decode());
        return chunks.join("");
      }
      bytesRead += count;
      if (bytesRead > MAX_DOCUMENT_BYTES) {
        throw new DocumentTooLargeError();
      }
      chunks.push(decoder.decode(buffer.subarray(0, count), { stream: true }));
    }
  } finally {
    await file.close();
  }
}

/**
 * Creates an empty file without ever touching an existing one, even one that
 * appears at the last moment.
 */
async function createFile(path: string): Promise<void> {
  try {
    await writeTextFile(path, "", { createNew: true });
  } catch (error) {
    if (!isAlreadyExists(error)) {
      throw error;
    }
  }
}

function kindOf({ type }: WatchEvent): WatchEventKind {
  if (typeof type === "string") {
    return "changed";
  }
  if ("remove" in type) {
    return "removed";
  }
  const isWholeRename =
    "modify" in type && type.modify.kind === "rename" && type.modify.mode === "both";
  return isWholeRename ? "renamed" : "changed";
}

/** The paths in the case they have on disk, or as they are when that cannot be told. */
const spellAsOnDisk = (paths: string[]): Promise<string[]> =>
  invoke<string[]>("spell_as_on_disk", { paths }).catch(() => paths);

const tauriFileSystem: FileSystemPort = {
  readText: readBoundedText,
  writeText: (path, text, mode) =>
    writeTextFile(path, text, mode === undefined ? undefined : { mode }),
  createFile,
  exists: (path) => exists(path),
  isThere: (path) => invoke<boolean>("is_file_there", { path }),
  lstat: async (path) => {
    const info = await lstat(path);
    return { isSymlink: info.isSymlink, ino: info.ino, dev: info.dev, mode: info.mode };
  },
  mkdir: (path) => mkdir(path, { recursive: true }),
  rename: (from, to) => rename(from, to),
  watch: async (path, options, onEvent) => {
    await waitForAccess(path);
    return watch(
      path,
      async (event) => {
        const paths = options.spelledAsOnDisk ? await spellAsOnDisk(event.paths) : event.paths;
        onEvent(paths, kindOf(event));
      },
      { delayMs: options.delayMs, recursive: options.recursive },
    );
  },
};

/**
 * Locks files between windows, but waits for access to the folder first, as a
 * lock must not be held while the user is asked. Every rename happens under the
 * lock of a file in the same folder, so none of them brings up the question.
 */
function createTauriFileLock(): FileLockPort {
  const lock = createFileLock(navigator.locks);
  return {
    run: async (path, task) => {
      await waitForAccess(dirName(path));
      return lock.run(path, task);
    },
  };
}

/**
 * Runs a project command, which would otherwise hold one of the few threads
 * that window commands also need while macOS asks.
 */
async function askProject<T>(command: string, root: string, query?: string): Promise<T> {
  await waitForAccess(root);
  return invoke<T>(command, { root, query });
}

/**
 * Lets the app save a picked file atomically and watch its folder, even in
 * dot folders such as `~/.config`, which the static file scope leaves out.
 */
async function withAccess(path: string | null): Promise<string | null> {
  if (path !== null) {
    await invoke("grant_document_access", { path });
  }
  return path;
}

/** Asks whether to save the open text, with `label` on the button that does. */
const askToSave = (text: string, label: string): Promise<SaveChoice> =>
  askBeforeLoss<SaveChoice>(
    text,
    { label, value: "save" },
    { label: messages.buttons.discard, value: "discard" },
  );

const tauriDialogs: DialogPort = {
  showError: async (text) => {
    await message(text, { title: DIALOG_TITLE, kind: "error" });
  },
  askSaveChanges: () => askToSave(messages.askSaveChanges, messages.buttons.save),
  askSaveMissing: (fileName) =>
    askToSave(messages.askSaveMissing(fileName), messages.buttons.saveAs),
  askReloadExternalChange: (fileName) =>
    askBeforeLoss<ConflictChoice>(
      messages.askReload(fileName),
      { label: messages.buttons.keep, value: "keep" },
      { label: messages.buttons.reload, value: "reload" },
    ),
  pickFile: async (kind) => {
    const filters = kind === "typst" ? TYPST_FILTERS : undefined;
    const path = await open({ multiple: false, directory: false, filters });
    return withAccess(typeof path === "string" ? path : null);
  },
  pickFolder: async () => {
    const path = await open({ multiple: false, directory: true, recursive: true });
    return typeof path === "string" ? path : null;
  },
  pickSavePath: async (defaultPath) => withAccess(await save({ defaultPath })),
};

/**
 * Wires the document layer to Tauri's file system, dialogs, opener, project
 * index commands, and window close event.
 */
export function createTauriPorts(): DocumentPorts {
  return {
    fs: tauriFileSystem,
    fileLock: createTauriFileLock(),
    dialogs: tauriDialogs,
    project: {
      listFiles: (root) => askProject("list_project_files", root),
      listAssets: (root) => askProject("list_project_assets", root),
      readNotes: (root) => askProject("read_project_notes", root),
      search: async (root, query) =>
        query.trim().length === 0 ? [] : askProject("search_project", root, query),
    },
    opener: {
      openPath: (path) => openPath(path),
      revealPath: (path) => revealItemInDir(path),
    },
    storage: localStorage,
    window: {
      onCloseRequested: (mayClose) =>
        getCurrentWindow().onCloseRequested(async (event) => {
          if (!(await mayClose())) {
            event.preventDefault();
          }
        }),
    },
  };
}
