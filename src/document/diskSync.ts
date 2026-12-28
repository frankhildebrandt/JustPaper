import { applyPutOff, applyRename, recordSnapshot, diskChangeAction, isDirty } from "../documentSession";
import { detectLineEnding } from "../lineEndings";
import { bindOpenFileWatch, OPEN_FILE_WATCH_DELAY_MS } from "../openFileWatch";
import { baseName, dirName, isSamePath } from "../projectPath";
import { ATOMIC_TEMP_SUFFIX } from "./atomicWrite";
import { readDisk, type DiskSnapshot } from "./diskText";
import type { EditorBuffer } from "./editorBuffer";
import { isFileSeen } from "./fileSeen";
import { messages } from "./messages";
import { bindMovedFile } from "./movedFile";
import type { NavigationHistory } from "./navigationHistory";
import type { ConflictChoice, DialogPort, FileSystemPort, WatchEventKind } from "./ports";
import type { SessionStore } from "./sessionStore";
import { runStep, type FollowUp, type StepOrder } from "./writeQueue";

type Question = { path: string; settled: Promise<boolean> };

type DiskSync = {
  follow: (path: string | null) => void;
  /**
   * Part of a queue step: takes over what changed on disk. Returns how the step
   * ends, "unreadable" when the file is there but must not be overwritten
   * unseen, "moved" when the session has the new path of a renamed file, whose
   * content is left for the next step, or undefined when the file holds nothing
   * new and may be written. Asks about a version the user put off only when
   * `mayAskAgain` is set.
   */
  reconcile: (mayAskAgain: boolean) => Promise<FollowUp | "unreadable" | "moved" | undefined>;
  /** Goes on with a file that was renamed; false when there is none. */
  followRename: () => Promise<boolean>;
  /** Remembers which file is at `path`, so that it is known again after a rename. */
  noteFile: (path: string) => Promise<void>;
  /** The result of the open conflict question, or null when none is open. */
  openQuestion: () => Promise<boolean> | null;
  disconnect: () => void;
};

type DiskSyncDeps = StepOrder & {
  store: SessionStore;
  fs: FileSystemPort;
  dialogs: DialogPort;
  buffer: EditorBuffer;
  history: NavigationHistory;
  /** Writes the buffer to `path`, as a queue step. */
  overwrite: (path: string) => Promise<FollowUp>;
  /** Tells the user that `path` cannot be read and was left alone. */
  reportUnreadable: (path: string) => Promise<false>;
};

/**
 * Keeps the open document in step with its file: goes along when it is renamed
 * within its folder, reloads a clean buffer after external edits, asks when
 * both sides changed, stays quiet about a version the user put off until a save
 * asks again or the file changes, and tells the user once per file when the OS
 * refuses to watch it. Every look at the file is one queue step; only the
 * conflict question stays outside, and at most one is open.
 */
export function bindDiskSync(deps: DiskSyncDeps): DiskSync {
  const { store, fs, dialogs, buffer, history } = deps;
  const moved = bindMovedFile(fs);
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
   * Part of a queue step: goes on with the open file under its new path, if it
   * certainly has one, and takes the temp file of an interrupted save along.
   */
  const takeNewPath = async (path: string, isGone: boolean): Promise<boolean> => {
    const next = await moved.newPath(path, isGone);
    if (next === undefined) {
      return false;
    }
    await fs
      .rename(`${path}${ATOMIC_TEMP_SUFFIX}`, `${next}${ATOMIC_TEMP_SUFFIX}`)
      .catch(() => undefined);
    if (store.get().path !== path) {
      return false;
    }
    history.rename(path, next);
    store.set(applyRename(store.get(), next));
    return true;
  };

  /**
   * Part of a queue step: reads the open file, or tells that it was renamed. One
   * that has just vanished gets a moment to come back, as many programs save by
   * moving the old file away.
   */
  const look = async (path: string): Promise<DiskSnapshot | "missing" | "unreadable" | "moved"> => {
    const disk = await readDisk(fs, path);
    const isGone =
      disk === "missing" && (store.get().isFileMissing || !(await isFileSeen(fs, path)));
    if (await takeNewPath(path, isGone)) {
      return "moved";
    }
    const latest = disk === "missing" && !isGone ? await readDisk(fs, path) : disk;
    if (typeof latest !== "string") {
      await moved.note(path);
    }
    return latest;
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
    const disk = await look(path);
    if (disk === "moved") {
      return () => carryOut(choice, answered);
    }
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

  /** Carries out the answer to the conflict question as the next step. */
  const carryOut = (choice: ConflictChoice, answered: string): Promise<boolean> => {
    const { path } = store.get();
    return runStep(deps, () => path, async () =>
      path === null ? () => false : settleConflict(path, choice, answered),
    );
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
    return store.get().path === path && carryOut(choice, answered);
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

  const reconcile = async (
    mayAskAgain: boolean,
  ): Promise<FollowUp | "unreadable" | "moved" | undefined> => {
    const { path } = store.get();
    if (path === null) {
      return undefined;
    }
    if (question?.path === path) {
      return askOnce(path);
    }
    const generation = buffer.generation();
    const disk = await look(path);
    if (disk === "moved") {
      return disk;
    }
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
      if (settled === "moved") {
        return onFileChanged;
      }
      return typeof settled === "function" ? settled : () => true;
    });

  /**
   * Looks at the open file when an event is about it, and also when it is about
   * another file while the open one has just gone or has that name now: macOS may
   * report only the new name of a renamed file.
   */
  const onEvent = async (
    path: string,
    eventPaths: string[],
    kind: WatchEventKind,
  ): Promise<void> => {
    const isRenamed = await moved.recognise(path, eventPaths, kind);
    const isAboutFile = isRenamed || eventPaths.some((eventPath) => isSamePath(eventPath, path));
    const session = store.get();
    if (session.path !== path || (!isAboutFile && session.isFileMissing)) {
      return;
    }
    if (isAboutFile || !(await fs.isThere(path).catch(() => false))) {
      await onFileChanged();
    }
  };

  /**
   * Only for a file that was recognised under another name, so that nobody has
   * to wait for one that was deleted. An earlier step may have followed it.
   */
  const followRename = async (): Promise<boolean> => {
    const { path } = store.get();
    if (path === null || !moved.isRecognised()) {
      return false;
    }
    return runStep(deps, () => store.get().path, async () => {
      const isFollowed =
        store.get().path !== path ||
        (!(await isFileSeen(fs, path)) && (await takeNewPath(path, true)));
      return () => isFollowed;
    });
  };

  const watch = bindOpenFileWatch(
    async (path, onEvent) => {
      const dir = dirName(path);
      if (dir === "") {
        return () => undefined;
      }
      try {
        return await fs.watch(dir, { delayMs: OPEN_FILE_WATCH_DELAY_MS, spelledAsOnDisk: true }, onEvent);
      } catch {
        reportUnwatchable(path);
        return () => undefined;
      }
    },
    (path, eventPaths, kind) => {
      void onEvent(path, eventPaths, kind);
    },
  );

  return {
    follow: (path) => {
      watch.follow(path);
      if (path !== null) {
        void moved.note(path);
      }
    },
    reconcile,
    followRename,
    noteFile: moved.note,
    openQuestion: () => question?.settled ?? null,
    disconnect: watch.disconnect,
  };
}
