import { recordSnapshot, diskChangeAction, isDirty } from "../documentSession";
import { detectLineEnding } from "../lineEndings";
import { bindOpenFileWatch, OPEN_FILE_WATCH_DELAY_MS } from "../openFileWatch";
import { baseName, dirName } from "../projectPath";
import { readDisk, type DiskSnapshot } from "./diskText";
import type { EditorBuffer } from "./editorBuffer";
import { messages } from "./messages";
import type { ConflictChoice, DialogPort, FileSystemPort } from "./ports";
import type { SessionStore } from "./sessionStore";
import { runStep, type FollowUp, type WriteQueue } from "./writeQueue";

/** Some programs delete a file and put the new one in its place when they save. */
const REPLACING_MS = 1000;

type Question = { path: string; settled: Promise<boolean> };

export type Reconciled = FollowUp | "unreadable" | "missing" | undefined;

type DiskSync = {
  follow: (path: string | null) => void;
  /**
   * Part of a queue step: takes over what changed on disk. Returns how the step
   * ends, "unreadable" when the file is there but must not be overwritten
   * unseen, "missing" when there is none, or undefined when it holds nothing
   * new. In the last two cases it may be written.
   */
  reconcile: () => Promise<Reconciled>;
  /** Takes note of an open file that is gone, so its text counts as unsaved. */
  noticeMissing: () => Promise<void>;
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
  /** Tells the user that `path` cannot be read and was left alone. */
  reportUnreadable: (path: string) => Promise<false>;
};

/**
 * Keeps the open document in step with its file: reloads a clean buffer after
 * external edits, asks when both sides changed, and tells the user once per
 * file when the OS refuses to watch it. A file that stays away leaves its text
 * unsaved, so another one in its place is a change on both sides. Every look at
 * the file is one queue step; only the conflict question stays outside, and at
 * most one is open.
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
  const reloadUnlessTyped = (path: string, disk: DiskSnapshot, discarded: string): FollowUp => {
    if (buffer.text() !== discarded) {
      return () => false;
    }
    reload(path, disk);
    return () => true;
  };

  /**
   * Carries out the answer to the conflict question, as a queue step, on the
   * file as it is by then.
   */
  const settleConflict = async (
    path: string,
    choice: ConflictChoice,
    answered: string,
  ): Promise<FollowUp> => {
    const disk = await readDisk(fs, path);
    if (store.get().path !== path) {
      return () => false;
    }
    if (disk === "unreadable") {
      return () => deps.reportUnreadable(path);
    }
    if (choice === "keep") {
      return deps.overwrite(path);
    }
    return disk === "missing" ? () => false : reloadUnlessTyped(path, disk, answered);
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
    return runStep(queue, () => settleConflict(path, choice, answered));
  };

  /**
   * Opens the conflict question at once, or joins the one that is open.
   */
  const askOnce = (path: string): FollowUp => {
    question ??= { path, settled: resolveConflict(path) };
    const { settled } = question;
    return () => settled;
  };

  const reconcile = async (): Promise<Reconciled> => {
    const { path } = store.get();
    if (path === null) {
      return undefined;
    }
    if (question?.path === path) {
      return askOnce(path);
    }
    const generation = buffer.generation();
    const disk = await readDisk(fs, path);
    if (buffer.generation() !== generation) {
      return () => false;
    }
    if (typeof disk === "string") {
      return disk;
    }
    const session = store.get();
    const text = buffer.text();
    const action = diskChangeAction(text, session.lastSaved, disk.text);
    if (action === "conflict" || (action === "reload" && session.isMissing)) {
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

  const isGone = async (path: string): Promise<boolean> =>
    (await readDisk(fs, path)) === "missing" && store.get().path === path;

  /** Looks for a missing file once more, as it may only be about to be replaced. */
  const confirmMissing = async (path: string): Promise<void> => {
    await new Promise((resolve) => setTimeout(resolve, REPLACING_MS));
    await queue.run(async () => {
      if (await isGone(path)) {
        store.set({ ...store.get(), isMissing: true });
      }
    });
  };

  const noticeMissing = async (): Promise<void> => {
    const session = store.get();
    const { path } = session;
    if (path !== null && !isDirty(session, buffer.text()) && (await queue.run(() => isGone(path)))) {
      await confirmMissing(path);
    }
  };

  const onFileChanged = (): Promise<boolean> =>
    runStep(queue, async () => {
      const settled = await reconcile();
      const { path } = store.get();
      if (settled === "missing" && path !== null) {
        return () => confirmMissing(path).then(() => true);
      }
      return typeof settled === "function" ? settled : () => true;
    });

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
    noticeMissing,
    openQuestion: () => question?.settled ?? null,
    disconnect: watch.disconnect,
  };
}
