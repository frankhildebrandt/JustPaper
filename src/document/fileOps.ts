import {
  applyForgetRecent,
  applyNew,
  isDirty,
  recordSnapshot,
  applyOpenFolder,
  applyOpenTypstDocument,
} from "../documentSession";
import { detectLineEnding, toLf } from "../lineEndings";
import { baseName, isUnderRoot, parentDir } from "../projectPath";
import type { CaretMemory } from "./caretMemory";
import type { EditorBuffer } from "./editorBuffer";
import { DocumentTooLargeError } from "./errors";
import { messages } from "./messages";
import type { NavigationHistory } from "./navigationHistory";
import type { DialogPort, FileSystemPort } from "./ports";
import type { Saving } from "./saving";
import type { SessionStore } from "./sessionStore";
import type { WriteQueue } from "./writeQueue";

const DOCUMENT_START_LINE = 1;

export type FileOps = {
  switchTo: (path: string, caretLine?: number) => Promise<boolean>;
  restore: (path: string) => Promise<void>;
  newDocument: () => Promise<void>;
  openDocument: () => Promise<void>;
  openFolder: () => Promise<void>;
  openRoot: (root: string) => Promise<void>;
  openTypstDocument: () => Promise<void>;
  ensureEmptyFile: (path: string) => Promise<boolean>;
};

type FileOpsDeps = {
  store: SessionStore;
  fs: FileSystemPort;
  dialogs: DialogPort;
  buffer: EditorBuffer;
  queue: WriteQueue;
  saving: Saving;
  carets: CaretMemory;
  history: NavigationHistory;
};

/**
 * Opens, switches, and creates documents. Every switch first lands pending
 * writes and asks about unsaved changes, so no edit is lost on the way.
 */
export function bindFileOps(deps: FileOpsDeps): FileOps {
  const { store, fs, dialogs, buffer, queue, saving, carets, history } = deps;
  let latestRequest = 0;

  /**
   * Starts a request to open a file; the returned check says whether no later
   * one has replaced it.
   */
  const startRequest = (): (() => boolean) => {
    latestRequest += 1;
    const request = latestRequest;
    return () => request === latestRequest;
  };

  /**
   * Reads a file to open, forgetting it from recents unless it was merely too large.
   */
  const readForOpening = async (path: string): Promise<string | undefined> => {
    try {
      return await fs.readText(path);
    } catch (error) {
      const tooLarge = error instanceof DocumentTooLargeError;
      if (!tooLarge) {
        store.set(applyForgetRecent(store.get(), path));
      }
      await dialogs.showError(tooLarge ? messages.tooLarge(baseName(path)) : messages.cannotOpen(baseName(path)));
      return undefined;
    }
  };

  const show = (path: string, raw: string, caretLine?: number): void => {
    const text = toLf(raw);
    const previous = store.get();
    buffer.load(text, {
      lineEnding: detectLineEnding(raw),
      caretLine,
      caretOffset: caretLine === undefined ? carets.offsetFor(path) : undefined,
    });
    history.remember(previous.path, path);
    store.set(recordSnapshot(store.get(), path, text));
    buffer.content.focus();
    buffer.content.revealCaret();
  };

  const resetToUntitled = (): void => {
    const previous = store.get();
    buffer.load("", { lineEnding: "\n" });
    history.remember(previous.path, null);
    store.set(applyNew(store.get()));
  };

  /**
   * Lands pending writes, then asks about unsaved changes; true means go ahead.
   */
  const settle = async (): Promise<boolean> => {
    await saving.flushPending();
    return saving.confirmProceed();
  };

  const unsavedText = (): string | null =>
    isDirty(store.get(), buffer.text()) ? buffer.text() : null;

  /**
   * Replaces the open document with the file at `path`. Text typed while that
   * file was being read is settled like any other, and the file read again. The
   * exchange is a queue step, so that no write is under way when it happens.
   */
  const adopt = async (
    path: string,
    isLatest: () => boolean,
    caretLine?: number,
  ): Promise<boolean> => {
    while (isLatest() && (await settle())) {
      const discarded = unsavedText();
      const raw = await readForOpening(path);
      if (raw === undefined) {
        return false;
      }
      const shown = await queue.run(async () => {
        const unsaved = unsavedText();
        if (!isLatest() || (unsaved !== null && unsaved !== discarded)) {
          return false;
        }
        show(path, raw, caretLine);
        return true;
      });
      if (shown) {
        return true;
      }
    }
    return false;
  };

  const switchTo = async (path: string, caretLine?: number): Promise<boolean> => {
    const isLatest = startRequest();
    await saving.flushPending();
    if (store.get().path === path) {
      if (caretLine !== undefined) {
        buffer.content.setText(buffer.text(), caretLine);
        buffer.content.revealCaret();
      }
      buffer.content.focus();
      return true;
    }
    return adopt(path, isLatest, caretLine);
  };

  /**
   * Reopens the last file at startup unless the user already started typing.
   */
  const restore = async (path: string): Promise<void> => {
    const raw = await readForOpening(path);
    if (raw !== undefined && store.get().path === null && buffer.text() === "") {
      show(path, raw);
    }
  };

  const newDocument = async (): Promise<void> => {
    if (!(await settle())) {
      return;
    }
    resetToUntitled();
    buffer.content.focus();
  };

  const openDocument = async (): Promise<void> => {
    const path = await dialogs.pickFile("document");
    if (path !== null) {
      await adopt(path, startRequest(), DOCUMENT_START_LINE);
    }
  };

  const openRoot = async (root: string): Promise<void> => {
    if (!(await settle())) {
      return;
    }
    store.set(applyOpenFolder(store.get(), root));
    const path = store.get().path;
    if (path !== null && !isUnderRoot(path, root)) {
      resetToUntitled();
    }
    buffer.content.focus();
  };

  const openFolder = async (): Promise<void> => {
    const root = await dialogs.pickFolder();
    if (root !== null) {
      await openRoot(root);
    }
  };

  const openTypstDocument = async (): Promise<void> => {
    const path = await dialogs.pickFile("typst");
    if (path !== null && (await adopt(path, startRequest(), DOCUMENT_START_LINE))) {
      store.set(applyOpenTypstDocument(store.get(), path));
    }
  };

  const ensureEmptyFile = async (path: string): Promise<boolean> => {
    if (await fs.exists(path)) {
      return true;
    }
    try {
      const parent = parentDir(path);
      if (parent) {
        await fs.mkdir(parent);
      }
      await fs.writeText(path, "");
      return true;
    } catch {
      await dialogs.showError(messages.cannotCreate(baseName(path)));
      return false;
    }
  };

  return {
    switchTo,
    restore,
    newDocument,
    openDocument,
    openFolder,
    openRoot,
    openTypstDocument,
    ensureEmptyFile,
  };
}
