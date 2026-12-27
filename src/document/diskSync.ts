import { recordSnapshot, diskChangeAction, isDirty } from "../documentSession";
import { detectLineEnding } from "../lineEndings";
import { bindOpenFileWatch, OPEN_FILE_WATCH_DELAY_MS } from "../openFileWatch";
import { baseName, dirName } from "../projectPath";
import { readDiskSnapshot, type DiskSnapshot } from "./diskText";
import type { EditorBuffer } from "./editorBuffer";
import { messages } from "./messages";
import type { DialogPort, FileSystemPort } from "./ports";
import type { SessionStore } from "./sessionStore";

type DiskSync = {
  follow: (path: string | null) => void;
  handleExternalChange: () => Promise<boolean>;
  isConflictPending: () => boolean;
  /** Waits for a running reload or conflict, including the write that ends it. */
  whenSettled: () => Promise<void>;
  disconnect: () => void;
};

type DiskSyncDeps = {
  store: SessionStore;
  fs: FileSystemPort;
  dialogs: DialogPort;
  buffer: EditorBuffer;
  writeTo: (path: string) => Promise<boolean>;
};

/**
 * Keeps the open document in step with its file: reloads a clean buffer after
 * external edits, asks when both sides changed, and tells the user once per
 * file when the OS refuses to watch it.
 */
export function bindDiskSync(deps: DiskSyncDeps): DiskSync {
  const { store, fs, dialogs, buffer } = deps;
  let conflictPending = false;
  let settling: Promise<boolean> | null = null;
  const unwatchable = new Set<string>();

  const reportUnwatchable = (path: string): void => {
    if (unwatchable.has(path)) {
      return;
    }
    unwatchable.add(path);
    void dialogs.showError(messages.watchUnavailable(baseName(path)));
  };

  /**
   * Replaces the buffer with a disk snapshot, keeping the caret where it was.
   */
  const reload = (path: string, disk: DiskSnapshot): void => {
    buffer.load(disk.text, {
      lineEnding: detectLineEnding(disk.raw),
      caretOffset: buffer.content.getCaretOffset(),
    });
    store.set(recordSnapshot(store.get(), path, disk.text));
  };

  /**
   * Reads the open file, and reads it again when a save, rename or switch
   * overtook the read, so nobody acts on text older than the session.
   */
  const readOpenFile = async (path: string): Promise<DiskSnapshot | undefined> => {
    const session = store.get();
    const disk = await readDiskSnapshot(fs, path);
    return store.get() === session ? disk : readOpenFile(path);
  };

  /**
   * Reloads on the user's word, but keeps text typed after that answer.
   */
  const reloadUnlessTyped = async (path: string): Promise<boolean> => {
    const discarded = buffer.text();
    const disk = await readOpenFile(path);
    if (disk === undefined || store.get().path !== path || buffer.text() !== discarded) {
      return false;
    }
    reload(path, disk);
    return true;
  };

  /**
   * Asks whether an external edit or the unsaved buffer wins and carries out
   * the answer; true when that worked. Saving pauses meanwhile so neither side
   * is overwritten silently.
   */
  const resolveConflict = async (path: string): Promise<boolean> => {
    conflictPending = true;
    try {
      const choice = await dialogs.askReloadExternalChange(baseName(path));
      if (store.get().path !== path) {
        return false;
      }
      return await (choice === "keep" ? deps.writeTo(path) : reloadUnlessTyped(path));
    } finally {
      conflictPending = false;
    }
  };

  const settle = async (): Promise<boolean> => {
    const path = store.get().path;
    if (buffer.isApplying() || path === null) {
      return false;
    }
    const disk = await readOpenFile(path);
    if (disk === undefined || store.get().path !== path) {
      return false;
    }
    const text = buffer.text();
    const action = diskChangeAction(text, store.get().lastSaved, disk.text);
    if (action === "conflict") {
      return resolveConflict(path);
    }
    if (action === "reload") {
      reload(path, disk);
      return true;
    }
    if (disk.text === text && isDirty(store.get(), text)) {
      store.set(recordSnapshot(store.get(), path, text));
    }
    return disk.text === text;
  };

  /**
   * Brings the buffer and a file that changed on disk back together; true when
   * that worked. Calls made while this is under way share its result, so there
   * is never more than one question.
   */
  const handleExternalChange = (): Promise<boolean> => {
    settling ??= settle().finally(() => {
      settling = null;
    });
    return settling;
  };

  const whenSettled = async (): Promise<void> => {
    await Promise.allSettled([settling]);
  };

  /**
   * Looks at the file again after anything already under way, which may have
   * read it before this change.
   */
  const onFileChanged = async (): Promise<void> => {
    await whenSettled();
    await handleExternalChange();
  };

  const watch = bindOpenFileWatch(
    async (path, onEvent) => {
      const dir = dirName(path);
      if (dir === "") {
        return () => undefined;
      }
      try {
        return await fs.watch(dir, { delayMs: OPEN_FILE_WATCH_DELAY_MS }, onEvent);
      } catch {
        reportUnwatchable(path);
        return () => undefined;
      }
    },
    () => {
      void onFileChanged();
    },
  );

  return {
    follow: watch.follow,
    handleExternalChange,
    isConflictPending: () => conflictPending,
    whenSettled,
    disconnect: watch.disconnect,
  };
}
