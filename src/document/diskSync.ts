import { recordSnapshot, diskChangeAction } from "../documentSession";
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
  handleExternalChange: () => Promise<void>;
  isConflictPending: () => boolean;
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
   * Asks whether an external edit or the unsaved buffer wins; autosave pauses
   * meanwhile so neither side is overwritten silently.
   */
  const resolveConflict = async (path: string): Promise<void> => {
    conflictPending = true;
    try {
      const choice = await dialogs.askReloadExternalChange(baseName(path));
      if (store.get().path !== path) {
        return;
      }
      if (choice === "keep") {
        await deps.writeTo(path);
        return;
      }
      const disk = await readDiskSnapshot(fs, path);
      if (disk !== undefined && store.get().path === path) {
        reload(path, disk);
      }
    } finally {
      conflictPending = false;
    }
  };

  const handleExternalChange = async (): Promise<void> => {
    const path = store.get().path;
    if (buffer.isApplying() || conflictPending || path === null) {
      return;
    }
    const disk = await readDiskSnapshot(fs, path);
    if (disk === undefined || store.get().path !== path) {
      return;
    }
    const action = diskChangeAction(buffer.text(), store.get().lastSaved, disk.text);
    if (action === "reload") {
      reload(path, disk);
    } else if (action === "conflict") {
      await resolveConflict(path);
    }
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
      void handleExternalChange();
    },
  );

  return {
    follow: watch.follow,
    handleExternalChange,
    isConflictPending: () => conflictPending,
    disconnect: watch.disconnect,
  };
}
