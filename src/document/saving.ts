import { bindDebounce, type Debounced } from "../debounce";
import { applySaveFailed, recordSnapshot, isDirty } from "../documentSession";
import { withLineEnding, type LineEnding } from "../lineEndings";
import { baseName } from "../projectPath";
import { writeTextAtomically } from "./atomicWrite";
import type { EditorBuffer } from "./editorBuffer";
import { messages } from "./messages";
import type { DialogPort, FileSystemPort } from "./ports";
import type { SessionStore } from "./sessionStore";
import { runStep, type FollowUp, type StepOrder } from "./writeQueue";

const AUTOSAVE_DELAY_MS = 800;
const UNTITLED_FILE = "Unbenannt.md";

type WriteOrigin = "user" | "autosave";

/** What to write, taken from the editor at one moment. */
type Draft = { text: string; lineEnding: LineEnding; generation: number };

export type Saving = {
  /** Takes the text as it is now, for a later `saveAs`. */
  takeDraft: () => Draft;
  /**
   * Writes the text of this moment to `path`, whatever is there; only for use
   * within a queue step, by a caller that has settled that.
   */
  overwrite: (path: string) => Promise<FollowUp>;
  /** Tells the user that `path` cannot be read and was left alone. */
  reportUnreadable: (path: string) => Promise<false>;
  save: () => Promise<boolean>;
  /** Asks for a place and saves the open text there, or `chosen` if that is not open anymore. */
  saveAs: (defaultPath?: string, chosen?: Draft) => Promise<boolean>;
  autosave: Debounced;
  flushPending: () => Promise<void>;
  confirmProceed: () => Promise<boolean>;
};

type SavingDeps = StepOrder & {
  store: SessionStore;
  fs: FileSystemPort;
  dialogs: DialogPort;
  buffer: EditorBuffer;
  /**
   * Takes over what changed on disk; undefined when the file may be written,
   * "unreadable" when it must be left alone, "moved" when the file has another
   * path by now. Asks about a version the user put off only when `mayAskAgain`
   * is set.
   */
  reconcile: (mayAskAgain: boolean) => Promise<FollowUp | "unreadable" | "moved" | undefined>;
  openQuestion: () => Promise<boolean> | null;
  /** Remembers which file is at the path of the open document. */
  noteFile: (path: string) => Promise<void>;
};

/**
 * Owns every write of the open document: explicit saves, Save As, and
 * debounced autosave. Writes are atomic, and saving back is one queue step from
 * comparing to recording. Saving the open document to its own file never
 * overwrites a change made on disk since the last save, nor a file that cannot
 * be read; `reconcile` takes care of it instead. Only `overwrite` and Save As overwrite.
 */
export function bindSaving(deps: SavingDeps): Saving {
  const { store, fs, dialogs, buffer, queue } = deps;
  let reportedFailure: string | null = null;

  const openPath = (): string | null => store.get().path;

  /**
   * Shows a save failure once per path for autosaves, so a broken disk does not
   * pop a modal after every typing pause; explicit saves always report.
   */
  const reportFailure = async (
    path: string,
    origin: WriteOrigin,
    message: string,
  ): Promise<false> => {
    store.set(applySaveFailed(store.get(), path));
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
   * was loaded anew since the draft was taken. Without `mayCreate`, a file that
   * vanished meanwhile is looked for in a new attempt to save.
   */
  const write = async (
    path: string,
    origin: WriteOrigin,
    draft: Draft,
    mayCreate = true,
  ): Promise<FollowUp> => {
    try {
      const text = withLineEnding(draft.text, draft.lineEnding);
      if (!(await writeTextAtomically(fs, path, text, mayCreate))) {
        return () => saveBack(origin);
      }
    } catch {
      return () => reportFailure(path, origin, messages.cannotSave(baseName(path)));
    }
    reportedFailure = null;
    if (buffer.generation() === draft.generation) {
      store.set(recordSnapshot(store.get(), path, draft.text));
      await deps.noteFile(path);
    }
    return () => true;
  };

  const overwrite = (path: string): Promise<FollowUp> => write(path, "user", takeDraft());

  /**
   * Writes the text the user just chose a place for, even when the open file
   * is reloaded before the write gets its turn.
   */
  const writeTo = (path: string, draft: Draft): Promise<boolean> =>
    runStep(deps, () => path, () => write(path, "user", draft));

  /**
   * Writes the open document back to its own file, as a queue step, unless that
   * file changed on disk since the last save or cannot be read; then that is
   * settled or reported instead. An autosave leaves a conflict alone that the
   * user put off. A file that was renamed is saved in a step of its own, under
   * the lock of its new path.
   */
  const writeBack = async (origin: WriteOrigin): Promise<FollowUp> => {
    const settled = await deps.reconcile(origin === "user");
    if (typeof settled === "function") {
      return settled;
    }
    if (settled === "moved") {
      return () => saveBack(origin);
    }
    const { path, isFileMissing } = store.get();
    if (path === null) {
      return () => false;
    }
    return settled === "unreadable"
      ? () => reportUnreadable(path, origin)
      : write(path, origin, takeDraft(), isFileMissing);
  };

  /**
   * Saves the open text to its own file. Once the editor was loaded anew,
   * nothing is left to save, as the text was left or replaced in good order.
   */
  const saveBack = (origin: WriteOrigin): Promise<boolean> => {
    const generation = buffer.generation();
    return runStep(deps, openPath, async () =>
      buffer.generation() === generation ? writeBack(origin) : () => true,
    );
  };

  /**
   * Saves the text the user wants to have elsewhere, along with what was typed
   * while the place was chosen, but never another text opened by then.
   */
  const saveAs = async (defaultPath?: string, chosen = takeDraft()): Promise<boolean> => {
    const path = await dialogs.pickSavePath(defaultPath ?? store.get().path ?? UNTITLED_FILE);
    if (path === null) {
      return false;
    }
    return writeTo(path, buffer.generation() === chosen.generation ? takeDraft() : chosen);
  };

  const save = async (): Promise<boolean> =>
    store.get().path === null ? saveAs() : saveBack("user");

  const hasChanges = (): boolean => isDirty(store.get(), buffer.text());

  const autosaveStep = async (): Promise<FollowUp> =>
    hasChanges() ? writeBack("autosave") : () => true;

  /**
   * Compares with the last save only once earlier writes have landed, as they
   * may have saved text that was undone since. Without changes there is no file
   * to wait for, so the window can close at once.
   */
  const autosave = bindDebounce(async () => {
    await runStep(deps, () => (hasChanges() ? openPath() : null), autosaveStep);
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
   * Asks about unsaved changes; true means nothing would be lost by going on.
   * Text typed while the save was running is asked about again.
   */
  const confirmProceed = async (): Promise<boolean> => {
    if (!isDirty(store.get(), buffer.text())) {
      return true;
    }
    const choice = await dialogs.askSaveChanges();
    if (choice === "save") {
      return (await save()) && confirmProceed();
    }
    return choice === "discard";
  };

  return { takeDraft, overwrite, reportUnreadable, save, saveAs, autosave, flushPending, confirmProceed };
}
