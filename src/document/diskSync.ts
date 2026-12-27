import { recordSnapshot, diskChangeAction, isDirty } from "../documentSession";
import { detectLineEnding } from "../lineEndings";
import { bindOpenFileWatch, OPEN_FILE_WATCH_DELAY_MS } from "../openFileWatch";
import { baseName, dirName } from "../projectPath";
import { readDiskSnapshot, type DiskSnapshot } from "./diskText";
import type { EditorBuffer } from "./editorBuffer";
import { messages } from "./messages";
import type { ConflictChoice, DialogPort, FileSystemPort } from "./ports";
import type { SessionStore } from "./sessionStore";
import { runStep, type FollowUp, type WriteQueue } from "./writeQueue";

type Question = { path: string; settled: Promise<boolean> };

type DiskSync = {
  follow: (path: string | null) => void;
  /**
   * Part of a queue step: takes over what changed on disk. Returns how the step
   * ends, or undefined when the file holds nothing new and may be written.
   */
  reconcile: () => Promise<FollowUp | undefined>;
  /** The result of the open conflict question, or null when none is open. */
  openQuestion: () => Promise<boolean> | null;
  disconnect: () => void;
};

type DiskSyncDeps = {
  store: SessionStore;
  fs: FileSystemPort;
  dialogs: DialogPort;
  buffer: EditorBuffer;
  queue: WriteQueue;
  /** Writes the buffer to `path`, as a queue step. */
  overwrite: (path: string) => Promise<FollowUp>;
};

/**
 * Keeps the open document in step with its file: reloads a clean buffer after
 * external edits, asks when both sides changed, and tells the user once per
 * file when the OS refuses to watch it. Every look at the file is one queue
 * step; only the conflict question stays outside, and at most one is open.
 */
export function bindDiskSync(deps: DiskSyncDeps): DiskSync {
  const { store, fs, dialogs, buffer, queue } = deps;
  let question: Question | null = null;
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
   * Reloads on the user's word, but keeps text typed after that answer.
   */
  const reloadUnlessTyped = async (path: string, discarded: string): Promise<FollowUp> => {
    const disk = await readDiskSnapshot(fs, path);
    if (disk === undefined || store.get().path !== path || buffer.text() !== discarded) {
      return () => false;
    }
    reload(path, disk);
    return () => true;
  };

  /**
   * Asks whether an external edit or the unsaved buffer wins and carries out
   * the answer as the next step; true when that worked.
   */
  const resolveConflict = async (path: string): Promise<boolean> => {
    let choice: ConflictChoice;
    try {
      choice = await dialogs.askReloadExternalChange(baseName(path));
    } finally {
      question = null;
    }
    const answered = buffer.text();
    return runStep(queue, async () => {
      if (store.get().path !== path) {
        return () => false;
      }
      return choice === "keep" ? deps.overwrite(path) : reloadUnlessTyped(path, answered);
    });
  };

  /**
   * Opens the conflict question at once, or joins the one that is open.
   */
  const askOnce = (path: string): FollowUp => {
    question ??= { path, settled: resolveConflict(path) };
    const { settled } = question;
    return () => settled;
  };

  const reconcile = async (): Promise<FollowUp | undefined> => {
    const { path } = store.get();
    if (path === null) {
      return undefined;
    }
    if (question?.path === path) {
      return askOnce(path);
    }
    const generation = buffer.generation();
    const disk = await readDiskSnapshot(fs, path);
    if (buffer.generation() !== generation) {
      return () => false;
    }
    if (disk === undefined) {
      return undefined;
    }
    const session = store.get();
    const text = buffer.text();
    const action = diskChangeAction(text, session.lastSaved, disk.text);
    if (action === "conflict") {
      return askOnce(path);
    }
    if (action === "reload") {
      reload(path, disk);
      return () => true;
    }
    if (disk.text === text && isDirty(session, text)) {
      store.set(recordSnapshot(session, path, text));
    }
    return undefined;
  };

  const onFileChanged = (): Promise<boolean> =>
    runStep(queue, async () => (await reconcile()) ?? (() => true));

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
    reconcile,
    openQuestion: () => question?.settled ?? null,
    disconnect: watch.disconnect,
  };
}
