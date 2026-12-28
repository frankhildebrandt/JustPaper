import { applyPutOff, recordSnapshot, diskChangeAction, isDirty } from "../documentSession";
import { detectLineEnding } from "../lineEndings";
import { bindOpenFileWatch, OPEN_FILE_WATCH_DELAY_MS } from "../openFileWatch";
import { baseName, dirName } from "../projectPath";
import { readDisk, type DiskSnapshot } from "./diskText";
import type { EditorBuffer } from "./editorBuffer";
import { messages } from "./messages";
import type { ConflictChoice, DialogPort, FileSystemPort } from "./ports";
import type { SessionStore } from "./sessionStore";
import { runStep, type FollowUp, type StepOrder } from "./writeQueue";

type Question = { path: string; settled: Promise<boolean> };

type DiskSync = {
  follow: (path: string | null) => void;
  /**
   * Part of a queue step: takes over what changed on disk. Returns how the step
   * ends, "unreadable" when the file is there but must not be overwritten
   * unseen, or undefined when it holds nothing new and may be written. Asks
   * about a version the user put off only when `mayAskAgain` is set.
   */
  reconcile: (mayAskAgain: boolean) => Promise<FollowUp | "unreadable" | undefined>;
  /** The result of the open conflict question, or null when none is open. */
  openQuestion: () => Promise<boolean> | null;
  disconnect: () => void;
};

type DiskSyncDeps = StepOrder & {
  store: SessionStore;
  fs: FileSystemPort;
  dialogs: DialogPort;
  buffer: EditorBuffer;
  /** Writes the buffer to `path`, as a queue step. */
  overwrite: (path: string) => Promise<FollowUp>;
  /** Tells the user that `path` cannot be read and was left alone. */
  reportUnreadable: (path: string) => Promise<false>;
};

/**
 * Keeps the open document in step with its file: reloads a clean buffer after
 * external edits, asks when both sides changed, stays quiet about a version
 * the user put off until a save asks again or the file changes, and tells the
 * user once per file when the OS refuses to watch it. Every look at the file is
 * one queue step; only the conflict question stays outside, and at most one is
 * open.
 */
export function bindDiskSync(deps: DiskSyncDeps): DiskSync {
  const { store, fs, dialogs, buffer } = deps;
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
   * file as it is by then. Without a decision both versions stay as they are.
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
    if (choice === "cancel") {
      store.set(applyPutOff(store.get(), typeof disk === "string" ? null : disk.text));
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
   * the answer as the next step; true when that settled the conflict.
   */
  const resolveConflict = async (path: string): Promise<boolean> => {
    let choice: ConflictChoice;
    try {
      choice = await dialogs.askReloadExternalChange(baseName(path));
    } finally {
      question = null;
    }
    const answered = buffer.text();
    return runStep(deps, () => path, () => settleConflict(path, choice, answered));
  };

  /**
   * Opens the conflict question at once, or joins the one that is open.
   */
  const askOnce = (path: string): FollowUp => {
    question ??= { path, settled: resolveConflict(path) };
    const { settled } = question;
    return () => settled;
  };

  const noteWhetherMissing = (isFileMissing: boolean): void => {
    if (store.get().isFileMissing !== isFileMissing) {
      store.set({ ...store.get(), isFileMissing });
    }
  };

  const forgetPutOff = (): void => {
    if (store.get().putOffText !== null) {
      store.set({ ...store.get(), putOffText: null });
    }
  };

  const reconcile = async (mayAskAgain: boolean): Promise<FollowUp | "unreadable" | undefined> => {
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
    noteWhetherMissing(disk === "missing");
    if (typeof disk === "string") {
      return disk === "missing" ? undefined : disk;
    }
    const session = store.get();
    const text = buffer.text();
    const action = diskChangeAction(text, session.lastSaved, disk.text);
    if (action === "conflict" && disk.text === session.putOffText && !mayAskAgain) {
      return () => false;
    }
    forgetPutOff();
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
    runStep(deps, () => store.get().path, async () => {
      const settled = await reconcile(false);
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
    openQuestion: () => question?.settled ?? null,
    disconnect: watch.disconnect,
  };
}
