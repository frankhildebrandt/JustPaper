import { bindDebounce, type Debounced } from "../debounce";
import { recordSnapshot, isDirty, type DocumentSession } from "../documentSession";
import { withLineEnding } from "../lineEndings";
import { baseName } from "../projectPath";
import { writeTextAtomically } from "./atomicWrite";
import { readDiskSnapshot } from "./diskText";
import type { EditorBuffer } from "./editorBuffer";
import { messages } from "./messages";
import type { DialogPort, FileSystemPort } from "./ports";
import type { SessionStore } from "./sessionStore";
import type { WriteQueue } from "./writeQueue";

const AUTOSAVE_DELAY_MS = 800;
const UNTITLED_FILE = "Unbenannt.md";

type WriteOrigin = "user" | "autosave";
type WriteOutcome = "saved" | "failed" | "diverged";

/** The editor text to write and the document state it was taken from. */
type Draft = { text: string; session: DocumentSession; generation: number };

export type Saving = {
  /** Writes to `path` whatever is there; the caller has settled that with the user. */
  writeTo: (path: string) => Promise<boolean>;
  save: () => Promise<boolean>;
  saveAs: (defaultPath?: string) => Promise<boolean>;
  autosave: Debounced;
  flushPending: () => Promise<void>;
  confirmProceed: () => Promise<boolean>;
};

type SavingDeps = {
  store: SessionStore;
  fs: FileSystemPort;
  dialogs: DialogPort;
  buffer: EditorBuffer;
  queue: WriteQueue;
  isConflictPending: () => boolean;
  /** Settles a file that changed on disk; true when editor and file agree afterwards. */
  resolveDivergence: () => Promise<boolean>;
  divergenceSettled: () => Promise<void>;
};

/**
 * Owns every write of the open document: explicit saves, Save As, and
 * debounced autosave. Writes are queued and atomic. Saving the open document
 * to its own file never overwrites a change made on disk since the last save;
 * `resolveDivergence` settles it instead. Only `writeTo` and Save As overwrite.
 */
export function bindSaving(deps: SavingDeps): Saving {
  const { store, fs, dialogs, buffer, queue } = deps;
  let reportedFailure: string | null = null;

  /**
   * Shows a save failure once per path for autosaves, so a broken disk does not
   * pop a modal after every typing pause; explicit saves always report.
   */
  const reportFailure = async (path: string, origin: WriteOrigin): Promise<void> => {
    if (origin === "autosave" && reportedFailure === path) {
      return;
    }
    reportedFailure = path;
    await dialogs.showError(messages.cannotSave(baseName(path)));
  };

  const takeDraft = (): Draft => ({
    text: buffer.text(),
    session: store.get(),
    generation: buffer.generation(),
  });

  /**
   * Returns whether the editor still shows the document `draft` was taken from.
   */
  const isCurrent = (draft: Draft): boolean =>
    store.get().path === draft.session.path && buffer.generation() === draft.generation;

  /**
   * Returns whether `path` holds text that is neither the last save nor the
   * draft. Saves that landed while the draft was queued count as the last save;
   * a reload does not, because the draft never saw that text.
   */
  const hasDiverged = async (path: string, draft: Draft): Promise<boolean> => {
    const disk = await readDiskSnapshot(fs, path);
    const { lastSaved } = isCurrent(draft) ? store.get() : draft.session;
    return disk !== undefined && disk.text !== lastSaved && disk.text !== draft.text;
  };

  const write = async (path: string, origin: WriteOrigin, draft: Draft): Promise<WriteOutcome> => {
    try {
      await writeTextAtomically(fs, path, withLineEnding(draft.text, buffer.lineEnding()));
    } catch {
      await reportFailure(path, origin);
      return "failed";
    }
    reportedFailure = null;
    if (isCurrent(draft)) {
      store.set(recordSnapshot(store.get(), path, draft.text));
    }
    return "saved";
  };

  const writeTo = async (path: string): Promise<boolean> => {
    const draft = takeDraft();
    return (await queue.run(() => write(path, "user", draft))) === "saved";
  };

  /**
   * Writes the open document back to its own file. When that file changed on
   * disk since the last save, the result is how the divergence was settled;
   * that happens outside the queue, which must never wait for the user.
   */
  const writeBack = async (path: string, origin: WriteOrigin): Promise<boolean> => {
    const draft = takeDraft();
    const outcome = await queue.run(async () =>
      (await hasDiverged(path, draft)) ? "diverged" : write(path, origin, draft),
    );
    return outcome === "diverged" ? deps.resolveDivergence() : outcome === "saved";
  };

  const saveAs = async (defaultPath?: string): Promise<boolean> => {
    const path = await dialogs.pickSavePath(defaultPath ?? store.get().path ?? UNTITLED_FILE);
    return path === null ? false : writeTo(path);
  };

  /**
   * Saves the open document and returns whether that worked. While a conflict
   * question is open, its answer decides instead of another write.
   */
  const save = async (): Promise<boolean> => {
    const path = store.get().path;
    if (path === null) {
      return saveAs();
    }
    return deps.isConflictPending() ? deps.resolveDivergence() : writeBack(path, "user");
  };

  const autosave = bindDebounce(async () => {
    const session = store.get();
    if (session.path === null || deps.isConflictPending() || !isDirty(session, buffer.text())) {
      return;
    }
    await writeBack(session.path, "autosave");
  }, AUTOSAVE_DELAY_MS);

  /**
   * Lands everything under way: a due autosave, queued writes, and a divergence
   * one of them ran into, up to the user's answer and the write that follows.
   */
  const flushPending = async (): Promise<void> => {
    await autosave.flush();
    await queue.idle();
    await deps.divergenceSettled();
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

  return { writeTo, save, saveAs, autosave, flushPending, confirmProceed };
}
