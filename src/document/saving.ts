import { bindDebounce, type Debounced } from "../debounce";
import { recordSnapshot, isDirty } from "../documentSession";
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

export type Saving = {
  writeTo: (path: string, origin?: WriteOrigin) => Promise<boolean>;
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
  onDiverged: (path: string) => void;
};

/**
 * Owns every write of the open document: explicit saves, Save As, and
 * debounced autosave. Writes are queued and atomic; autosave refuses to
 * overwrite a file that changed on disk since the last save and hands the
 * divergence to `onDiverged` instead.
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

  /**
   * Returns whether `path` holds text that is neither the last save nor the buffer.
   */
  const hasDiverged = async (path: string, lastSaved: string, text: string): Promise<boolean> => {
    const disk = await readDiskSnapshot(fs, path);
    return disk !== undefined && disk.text !== lastSaved && disk.text !== text;
  };

  const write = async (
    path: string,
    origin: WriteOrigin,
    text: string,
    source: { path: string | null; lastSaved: string; generation: number },
  ): Promise<WriteOutcome> => {
    if (origin === "autosave" && source.path === path && (await hasDiverged(path, source.lastSaved, text))) {
      return "diverged";
    }
    try {
      await writeTextAtomically(fs, path, withLineEnding(text, buffer.lineEnding()));
    } catch {
      await reportFailure(path, origin);
      return "failed";
    }
    reportedFailure = null;
    const session = store.get();
    if (session.path === source.path && buffer.generation() === source.generation) {
      store.set(recordSnapshot(session, path, text));
    }
    return "saved";
  };

  const writeTo = async (path: string, origin: WriteOrigin = "user"): Promise<boolean> => {
    const text = buffer.text();
    const session = store.get();
    const source = { path: session.path, lastSaved: session.lastSaved, generation: buffer.generation() };
    const outcome = await queue.run(() => write(path, origin, text, source));
    if (outcome === "diverged") {
      deps.onDiverged(path);
    }
    return outcome === "saved";
  };

  const saveAs = async (defaultPath?: string): Promise<boolean> => {
    const path = await dialogs.pickSavePath(defaultPath ?? store.get().path ?? UNTITLED_FILE);
    return path === null ? false : writeTo(path);
  };

  const save = async (): Promise<boolean> => {
    const path = store.get().path;
    return path === null ? saveAs() : writeTo(path);
  };

  const autosave = bindDebounce(async () => {
    const session = store.get();
    if (session.path === null || deps.isConflictPending() || !isDirty(session, buffer.text())) {
      return;
    }
    await writeTo(session.path, "autosave");
  }, AUTOSAVE_DELAY_MS);

  const flushPending = async (): Promise<void> => {
    await autosave.flush();
    await queue.idle();
  };

  const confirmProceed = async (): Promise<boolean> => {
    if (!isDirty(store.get(), buffer.text())) {
      return true;
    }
    const choice = await dialogs.askSaveChanges();
    if (choice === "save") {
      return save();
    }
    return choice === "discard";
  };

  return { writeTo, save, saveAs, autosave, flushPending, confirmProceed };
}
