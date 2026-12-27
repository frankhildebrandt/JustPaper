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
  handleExternalChange: () => Promise<boolean>;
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
  let openConflict: Promise<boolean> | null = null;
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
   * Asks whether an external edit or the unsaved buffer wins and carries out
   * the answer; true when that worked.
   */
  const askWhichWins = async (path: string): Promise<boolean> => {
    const choice = await dialogs.askReloadExternalChange(baseName(path));
    if (store.get().path !== path) {
      return false;
    }
    if (choice === "keep") {
      return deps.writeTo(path);
    }
    const disk = await readDiskSnapshot(fs, path);
    if (disk === undefined || store.get().path !== path) {
      return false;
    }
    reload(path, disk);
    return true;
  };

  /**
   * Settles a conflict with a single question: whoever runs into it while the
   * question is open shares its result. Saving pauses meanwhile so neither side
   * is overwritten silently.
   */
  const resolveConflict = (path: string): Promise<boolean> => {
    openConflict ??= askWhichWins(path).finally(() => {
      openConflict = null;
    });
    return openConflict;
  };

  /**
   * Brings the buffer and a file that changed on disk back together; true when
   * both hold the same text afterwards.
   */
  const handleExternalChange = async (): Promise<boolean> => {
    const path = store.get().path;
    if (buffer.isApplying() || path === null) {
      return false;
    }
    if (openConflict !== null) {
      return openConflict;
    }
    const disk = await readDiskSnapshot(fs, path);
    if (disk === undefined || store.get().path !== path) {
      return false;
    }
    const action = diskChangeAction(buffer.text(), store.get().lastSaved, disk.text);
    if (action === "conflict") {
      return resolveConflict(path);
    }
    if (action === "reload") {
      reload(path, disk);
    }
    return disk.text === buffer.text();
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
    isConflictPending: () => openConflict !== null,
    disconnect: watch.disconnect,
  };
}
