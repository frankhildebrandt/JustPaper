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
} from "@tauri-apps/plugin-fs";
import { openPath, revealItemInDir } from "@tauri-apps/plugin-opener";
import type { ProjectNote, SearchHit } from "./types";
import { DocumentTooLargeError, MAX_DOCUMENT_BYTES } from "./errors";
import { messages } from "./messages";
import type { DialogPort, DocumentPorts, FileSystemPort, PickKind } from "./ports";

const READ_CHUNK_BYTES = 64 * 1024;
const DIALOG_TITLE = "JustPaper";
const DOCUMENT_FILTERS = [
  { name: "Markdown", extensions: ["md"] },
  { name: "Typst", extensions: ["typ"] },
  { name: "Text", extensions: ["txt"] },
];
const PICK_FILTERS: Record<PickKind, typeof DOCUMENT_FILTERS> = {
  document: DOCUMENT_FILTERS,
  typst: [{ name: "Typst", extensions: ["typ"] }],
};

/**
 * Reads strict UTF-8 text in chunks, failing fast above `MAX_DOCUMENT_BYTES`.
 */
async function readBoundedText(path: string): Promise<string> {
  const file = await openFile(path, { read: true });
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

const tauriFileSystem: FileSystemPort = {
  readText: readBoundedText,
  writeText: (path, text, mode) =>
    writeTextFile(path, text, mode === undefined ? undefined : { mode }),
  exists: (path) => exists(path),
  lstat: async (path) => {
    const info = await lstat(path);
    return { isSymlink: info.isSymlink, ino: info.ino, dev: info.dev, mode: info.mode };
  },
  mkdir: (path) => mkdir(path, { recursive: true }),
  rename: (from, to) => rename(from, to),
  watch: (path, options, onEvent) =>
    watch(path, (event) => onEvent(event.paths), {
      delayMs: options.delayMs,
      recursive: options.recursive,
    }),
};

const tauriDialogs: DialogPort = {
  showError: async (text) => {
    await message(text, { title: DIALOG_TITLE, kind: "error" });
  },
  askSaveChanges: async () => {
    const { save: yes, discard: no, cancel } = messages.buttons;
    const choice = await message(messages.askSaveChanges, {
      title: DIALOG_TITLE,
      kind: "warning",
      buttons: { yes, no, cancel },
    });
    if (choice === yes) {
      return "save";
    }
    return choice === no ? "discard" : "cancel";
  },
  askReloadExternalChange: async (fileName) => {
    const { reload, keep } = messages.buttons;
    const choice = await message(messages.askReload(fileName), {
      title: DIALOG_TITLE,
      kind: "warning",
      buttons: { ok: reload, cancel: keep },
    });
    return choice === reload ? "reload" : "keep";
  },
  pickFile: async (kind) => {
    const path = await open({ multiple: false, directory: false, filters: PICK_FILTERS[kind] });
    return typeof path === "string" ? path : null;
  },
  pickFolder: async () => {
    const path = await open({ multiple: false, directory: true, recursive: true });
    return typeof path === "string" ? path : null;
  },
  pickSavePath: (defaultPath) => save({ filters: DOCUMENT_FILTERS, defaultPath }),
};

/**
 * Wires the document layer to Tauri's file system, dialogs, opener, project
 * index commands, and window close event.
 */
export function createTauriPorts(): DocumentPorts {
  return {
    fs: tauriFileSystem,
    dialogs: tauriDialogs,
    project: {
      listFiles: (root) => invoke<string[]>("list_project_files", { root }),
      listAssets: (root) => invoke<string[]>("list_project_assets", { root }),
      readNotes: (root) => invoke<ProjectNote[]>("read_project_notes", { root }),
      search: async (root, query) =>
        query.trim().length === 0 ? [] : invoke<SearchHit[]>("search_project", { root, query }),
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
