import {
  applyForgetRecent,
  applyNew,
  recordSnapshot,
  applyOpenFolder,
  applyOpenTypstDocument,
} from "../documentSession";
import { detectLineEnding, toLf } from "../lineEndings";
import { baseName, isUnderRoot, parentDir } from "../projectPath";
import type { CaretMemory } from "./caretMemory";
import type { EditorBuffer } from "./editorBuffer";
import { DocumentTooLargeError } from "./errors";
import type { Leaving } from "./leaving";
import { messages } from "./messages";
import type { NavigationHistory } from "./navigationHistory";
import type { DialogPort, FileSystemPort } from "./ports";
import type { Saving } from "./saving";
import type { SessionStore } from "./sessionStore";
import type { WriteQueue } from "./writeQueue";

const DOCUMENT_START_LINE = 1;

type ShowOptions = { caretLine?: number; asTypstMain?: boolean };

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
  leaving: Leaving;
  carets: CaretMemory;
  history: NavigationHistory;
  /** Runs once another document is in the editor. */
  onSwitch: () => void;
};

/**
 * Opens, switches, and creates documents. Every switch first lands pending
 * writes and asks about unsaved changes and about a file that is gone, so no
 * text is lost on the way.
 */
export function bindFileOps(deps: FileOpsDeps): FileOps {
  const { store, fs, dialogs, buffer, queue, saving, leaving, carets, history, onSwitch } = deps;
  const { startRequest } = leaving;

  /**
   * Reads a file to open, forgetting it from recents unless it was merely too
   * large. A request that was replaced meanwhile fails silently.
   */
  const readForOpening = async (
    path: string,
    isLatest: () => boolean,
  ): Promise<string | undefined> => {
    try {
      return await fs.readText(path);
    } catch (error) {
      if (!isLatest()) {
        return undefined;
      }
      const tooLarge = error instanceof DocumentTooLargeError;
      if (!tooLarge) {
        store.set(applyForgetRecent(store.get(), path));
      }
      await dialogs.showError(tooLarge ? messages.tooLarge(baseName(path)) : messages.cannotOpen(baseName(path)));
      return undefined;
    }
  };

  const show = (path: string, raw: string, { caretLine, asTypstMain }: ShowOptions = {}): void => {
    const text = toLf(raw);
    const previous = store.get();
    buffer.load(text, {
      lineEnding: detectLineEnding(raw),
      caretLine,
      caretOffset: caretLine === undefined ? carets.offsetFor(path) : undefined,
    });
    history.remember(previous.path, path);
    const session = recordSnapshot(store.get(), path, text);
    store.set(asTypstMain ? applyOpenTypstDocument(session, path) : session);
    onSwitch();
    buffer.content.focus();
    buffer.content.revealCaret();
  };

  const resetToUntitled = (): void => {
    const previous = store.get();
    buffer.load("", { lineEnding: "\n" });
    history.remember(previous.path, null);
    store.set(applyNew(store.get()));
    onSwitch();
  };

  /**
   * Takes note of the open text before `target` is read; the returned check
   * says whether it was neither edited nor replaced since, nor saved to
   * `target`, which would make the text read from there outdated.
   */
  const watchForChanges = (target: string): (() => boolean) => {
    const revision = buffer.revision();
    const savedToTarget = (): string | null => {
      const { path, lastSaved } = store.get();
      return path === target ? lastSaved : null;
    };
    const before = savedToTarget();
    return () => buffer.revision() === revision && savedToTarget() === before;
  };

  /**
   * Replaces the open document with the file at `path`. When the open one
   * changed during the read, it is settled and the file read again. Whether
   * its own file is still there is checked last. The exchange is a queue step,
   * so that no write is under way when it happens.
   */
  const adopt = async (
    path: string,
    isLatest: () => boolean,
    options?: ShowOptions,
  ): Promise<boolean> => {
    while (await leaving.settle(isLatest)) {
      const isUnchanged = watchForChanges(path);
      const raw = await readForOpening(path, isLatest);
      if (raw === undefined) {
        return false;
      }
      if (isUnchanged() && !(await leaving.mayLeave(isLatest))) {
        return false;
      }
      const shown = await queue.run(async () => {
        const current = isLatest() && isUnchanged();
        if (current) {
          show(path, raw, options);
        }
        return current;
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
    return adopt(path, isLatest, { caretLine });
  };

  /**
   * Reopens the last file at startup unless the user already started typing.
   */
  const restore = async (path: string): Promise<void> => {
    const isLatest = startRequest();
    const raw = await readForOpening(path, isLatest);
    if (raw !== undefined && isLatest() && store.get().path === null && buffer.text() === "") {
      show(path, raw);
    }
  };

  const newDocument = async (): Promise<void> => {
    if (!(await leaving.release(startRequest()))) {
      return;
    }
    resetToUntitled();
    buffer.content.focus();
  };

  const openDocument = async (): Promise<void> => {
    const path = await dialogs.pickFile("document");
    if (path !== null) {
      await adopt(path, startRequest(), { caretLine: DOCUMENT_START_LINE });
    }
  };

  const openRoot = async (root: string): Promise<void> => {
    const isOutside = (): boolean => {
      const { path } = store.get();
      return path !== null && !isUnderRoot(path, root);
    };
    if (!(await leaving.release(startRequest(), isOutside))) {
      return;
    }
    store.set(applyOpenFolder(store.get(), root));
    if (isOutside()) {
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
    if (path !== null) {
      await adopt(path, startRequest(), { caretLine: DOCUMENT_START_LINE, asTypstMain: true });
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
      await fs.createFile(path);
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
