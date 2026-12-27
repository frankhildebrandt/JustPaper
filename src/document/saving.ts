import { bindDebounce, type Debounced } from "../debounce";
import { recordSnapshot, isDirty } from "../documentSession";
import { withLineEnding, type LineEnding } from "../lineEndings";
import { baseName } from "../projectPath";
import { writeTextAtomically } from "./atomicWrite";
import type { Reconciled } from "./diskSync";
import type { EditorBuffer } from "./editorBuffer";
import { messages } from "./messages";
import type { MissingFile } from "./missingFile";
import type { DialogPort, FileSystemPort } from "./ports";
import type { SessionStore } from "./sessionStore";
import { runStep, type FollowUp, type WriteQueue } from "./writeQueue";

const AUTOSAVE_DELAY_MS = 800;
const UNTITLED_FILE = "Unbenannt.md";

/** A retry is an autosave made up for, once the file it missed is back. */
type WriteOrigin = "user" | "autosave" | "retry";

/** What to write, taken from the editor at one moment. */
type Draft = { text: string; lineEnding: LineEnding; generation: number };

export type Saving = {
  /** Writes to `path` whatever is there; the caller has settled that with the user. */
  writeTo: (path: string) => Promise<boolean>;
  /** Writes the text of this moment to `path`; only for use within a queue step. */
  overwrite: (path: string) => Promise<FollowUp>;
  /** Tells the user that `path` cannot be read and was left alone. */
  reportUnreadable: (path: string) => Promise<false>;
  save: () => Promise<boolean>;
  saveAs: (defaultPath?: string) => Promise<boolean>;
  autosave: Debounced;
  flushPending: () => Promise<void>;
  /**
   * Lands pending writes, then asks about unsaved changes; true means nothing
   * would be lost by leaving the document at once. Asks nothing once
   * `isWanted` says that nobody wants to leave any more.
   */
  settle: (isWanted?: () => boolean) => Promise<boolean>;
};

type SavingDeps = {
  store: SessionStore;
  fs: FileSystemPort;
  dialogs: DialogPort;
  buffer: EditorBuffer;
  queue: WriteQueue;
  /**
   * Takes over what changed on disk; "unreadable" when the file must be left
   * alone.
   */
  reconcile: () => Promise<Reconciled>;
  openQuestion: () => Promise<boolean> | null;
  missingFile: MissingFile;
};

/**
 * Owns every write of the open document: explicit saves, Save As, and
 * debounced autosave. Writes are atomic, and saving back is one queue step from
 * comparing to recording. Saving the open document to its own file never
 * overwrites a change made on disk since the last save, nor a file that cannot
 * be read; `reconcile` takes care of it instead. Only `writeTo` and Save As overwrite.
 * An autosave does not bring back a file that was just deleted.
 */
export function bindSaving(deps: SavingDeps): Saving {
  const { store, fs, dialogs, buffer, queue, missingFile } = deps;
  let reportedFailure: string | null = null;

  /**
   * Shows a save failure once per path for autosaves, so a broken disk does not
   * pop a modal after every typing pause; explicit saves always report.
   */
  const reportFailure = async (
    path: string,
    origin: WriteOrigin,
    message: string,
  ): Promise<false> => {
    if (store.get().path === path) {
      store.set({ ...store.get(), hasSaveFailed: true });
    }
    if (origin === "user" || reportedFailure !== path) {
      reportedFailure = path;
      await dialogs.showError(message);
    }
    return false;
  };

  const reportUnreadable = (path: string, origin: WriteOrigin = "user"): Promise<false> =>
    reportFailure(path, origin, messages.unreadable(baseName(path)));

  const takeDraft = (): Draft => ({
    text: buffer.text(),
    lineEnding: buffer.lineEnding(),
    generation: buffer.generation(),
  });

  /**
   * Writes `draft` to `path`, as a queue step, and records it unless the editor
   * was loaded anew since the draft was taken.
   */
  const write = async (path: string, origin: WriteOrigin, draft: Draft): Promise<FollowUp> => {
    try {
      await writeTextAtomically(fs, path, withLineEnding(draft.text, draft.lineEnding));
    } catch {
      return () => reportFailure(path, origin, messages.cannotSave(baseName(path)));
    }
    reportedFailure = null;
    if (buffer.generation() === draft.generation) {
      store.set(recordSnapshot(store.get(), path, draft.text));
      missingFile.dismiss(true);
    }
    return () => true;
  };

  const overwrite = (path: string): Promise<FollowUp> => write(path, "user", takeDraft());

  /**
   * Writes the text the user just chose a place for, even when the open file
   * is reloaded before the write gets its turn.
   */
  const writeTo = (path: string): Promise<boolean> => {
    const draft = takeDraft();
    return runStep(queue, () => write(path, "user", draft));
  };

  /**
   * Writes the open document back to its own file, as a queue step, unless that
   * file changed on disk since the last save or cannot be read; then that is
   * settled or reported instead.
   */
  const writeBack = async (origin: WriteOrigin): Promise<FollowUp> => {
    const settled = await deps.reconcile();
    if (typeof settled === "function") {
      return settled;
    }
    const path = store.get().path;
    if (path === null) {
      return () => false;
    }
    if (settled === "unreadable") {
      return () => reportUnreadable(path, origin);
    }
    if (settled === undefined || origin === "user" || store.get().isMissing) {
      return write(path, origin, takeDraft());
    }
    if (origin === "autosave") {
      return autosaveOnceBack;
    }
    missingFile.giveUp();
    return () => false;
  };

  const saveAs = async (defaultPath?: string): Promise<boolean> => {
    const path = await dialogs.pickSavePath(defaultPath ?? store.get().path ?? UNTITLED_FILE);
    return path === null ? false : writeTo(path);
  };

  const save = (): Promise<boolean> =>
    store.get().path === null ? saveAs() : runStep(queue, () => writeBack("user"));

  /**
   * Compares with the last save only once earlier writes have landed, as they
   * may have saved text that was undone since.
   */
  const autosaveStep = async (origin: "autosave" | "retry"): Promise<FollowUp> =>
    isDirty(store.get(), buffer.text()) ? writeBack(origin) : () => true;

  const autosaveOnceBack = async (): Promise<boolean> =>
    (await missingFile.suspect()) && runStep(queue, () => autosaveStep("retry"));

  const autosave = bindDebounce(async () => {
    await runStep(queue, () => autosaveStep("autosave"));
  }, AUTOSAVE_DELAY_MS);

  /**
   * Lands a due autosave and waits until neither a step nor the conflict
   * question is left, as each can lead to the other.
   */
  const flushPending = async (): Promise<void> => {
    let steps: Promise<void>;
    do {
      await Promise.allSettled([deps.openQuestion()]);
      await autosave.flush();
      steps = queue.idle();
      await steps;
    } while (deps.openQuestion() !== null || queue.idle() !== steps);
  };

  /**
   * Asks about unsaved changes, and about a text whose file is gone; true means
   * nothing would be lost by going on.
   * Text typed while the save was running is asked about again, but nothing is
   * asked for a request that is no longer wanted.
   */
  const confirmProceed = async (isWanted: () => boolean): Promise<boolean> => {
    if (!isDirty(store.get(), buffer.text())) {
      return true;
    }
    if (!isWanted()) {
      return false;
    }
    const choice = await dialogs.askSaveChanges();
    if (choice === "save") {
      return (await save()) && confirmProceed(isWanted);
    }
    return choice === "discard";
  };

  /** Asks last, so that nothing can happen between the answer and what follows. */
  const settle = async (isWanted = () => true): Promise<boolean> => {
    await flushPending();
    await missingFile.notice();
    return confirmProceed(isWanted);
  };

  return { writeTo, overwrite, reportUnreadable, save, saveAs, autosave, flushPending, settle };
}
