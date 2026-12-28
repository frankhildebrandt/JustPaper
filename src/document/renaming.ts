import { applyRename } from "../documentSession";
import { displayName, renamePath, untitledCreatePath } from "../filename";
import { detectLineEnding, toLf, withLineEnding } from "../lineEndings";
import { baseName, relativeFromRoot } from "../projectPath";
import { appendTypstInclude } from "../typst/includes";
import { isCaseOnlyRename } from "../caseRename";
import { writeTextAtomically } from "./atomicWrite";
import type { EditorBuffer } from "./editorBuffer";
import { messages } from "./messages";
import { hasSameInode } from "./movedFile";
import type { NavigationHistory } from "./navigationHistory";
import type { DialogPort, FileSystemPort } from "./ports";
import type { Saving } from "./saving";
import type { SessionStore } from "./sessionStore";
import { runStep, type FollowUp, type StepOrder } from "./writeQueue";

const UNTITLED_ROOT = "/untitled";

type RenamingDeps = StepOrder & {
  store: SessionStore;
  fs: FileSystemPort;
  dialogs: DialogPort;
  buffer: EditorBuffer;
  saving: Saving;
  history: NavigationHistory;
};

/**
 * Returns whether `from` and `to` name the same file. Without inode numbers
 * (Windows) a case-only twin is assumed to be the same file, matching NTFS defaults.
 */
async function isSameFile(fs: FileSystemPort, from: string, to: string): Promise<boolean> {
  const [a, b] = await Promise.all([fs.lstat(from), fs.lstat(to)]);
  return a.ino === null || b.ino === null || hasSameInode(a, b);
}

/**
 * Returns whether renaming `from` to `to` would not replace another file. A
 * case-only rename is free only when the "existing" target is `from` itself,
 * as on case-insensitive volumes; on case-sensitive ones it is a distinct file.
 */
async function isRenameTargetFree(fs: FileSystemPort, from: string, to: string): Promise<boolean> {
  if (!(await fs.exists(to))) {
    return true;
  }
  return isCaseOnlyRename(from, to) && isSameFile(fs, from, to);
}

/**
 * Renames the open document from the header, or names an untitled one by
 * saving it (inside the project when one is open, else through Save As).
 */
export function bindRenaming(deps: RenamingDeps): (typed: string) => Promise<boolean> {
  const { store, fs, dialogs, buffer, queue, fileLock, saving, history } = deps;

  const refuse = async (reason: string): Promise<false> => {
    await dialogs.showError(reason);
    return false;
  };

  /**
   * Adds `newFile` to the Typst document in a queue step of its own, which is in
   * the queue as soon as this returns.
   */
  const addIncludeToMain = async (newFile: string): Promise<void> => {
    const { projectRoot, typstMain } = store.get();
    if (projectRoot === null || typstMain === null || newFile === typstMain) {
      return;
    }
    const newRelative = relativeFromRoot(projectRoot, newFile);
    const mainRelative = relativeFromRoot(projectRoot, typstMain);
    if (newRelative === undefined || mainRelative === undefined) {
      return;
    }
    try {
      await queue.run(() =>
        fileLock.run(typstMain, async () => {
          const raw = await fs.readText(typstMain);
          const text = toLf(raw);
          const next = appendTypstInclude(text, mainRelative, newRelative);
          if (next !== text) {
            await writeTextAtomically(fs, typstMain, withLineEnding(next, detectLineEnding(raw)));
          }
        }),
      );
    } catch {
      await dialogs.showError(messages.cannotSave(baseName(typstMain)));
    }
  };

  /**
   * Writes the open text to the new file `dest`, as a queue step, unless that
   * name is taken or the editor was loaded anew since `generation`. The include
   * is queued before the step ends, so whoever waits for the queue, such as a
   * closing window, waits for it as well.
   */
  const createNamed = async (dest: string, generation: number): Promise<FollowUp> => {
    const isTaken = await fs.exists(dest);
    if (buffer.generation() !== generation) {
      return () => false;
    }
    if (isTaken) {
      return () => refuse(messages.alreadyExists(baseName(dest)));
    }
    const written = await saving.overwrite(dest);
    if (store.get().path !== dest) {
      return written;
    }
    const including = addIncludeToMain(dest);
    return async () => {
      await including;
      return written();
    };
  };

  /** Saves the open text under its first name, unless another document is opened meanwhile. */
  const nameUntitled = async (typed: string): Promise<boolean> => {
    const { projectRoot, typstMain } = store.get();
    if (projectRoot === null) {
      const dest = untitledCreatePath(UNTITLED_ROOT, typed);
      return dest === undefined ? false : saving.saveAs(baseName(dest));
    }
    const dest = untitledCreatePath(projectRoot, typed, typstMain === null ? "note.md" : "note.typ");
    if (dest === undefined) {
      return false;
    }
    const generation = buffer.generation();
    return runStep(deps, () => dest, () => createNamed(dest, generation));
  };

  /**
   * Moves the file and the session together, as one queue step, so no save can
   * recreate the old path in between. A document opened during the move keeps
   * its own path.
   */
  const moveOpenFile = async (from: string, to: string): Promise<FollowUp> => {
    if (store.get().path !== from) {
      return () => false;
    }
    if (!(await isRenameTargetFree(fs, from, to))) {
      return () => refuse(messages.alreadyExists(baseName(to)));
    }
    try {
      await fs.rename(from, to);
    } catch {
      return () => refuse(messages.cannotRename(displayName(from)));
    }
    history.rename(from, to);
    if (store.get().path === from) {
      store.set(applyRename(store.get(), to));
    }
    return () => true;
  };

  const renameOnDisk = async (from: string, to: string): Promise<boolean> => {
    await saving.flushPending();
    return runStep(deps, () => from, () => moveOpenFile(from, to));
  };

  return async (nextDisplayName) => {
    const typed = nextDisplayName.trim();
    const path = store.get().path;
    if (typed === displayName(path)) {
      return true;
    }
    if (path === null) {
      return nameUntitled(typed);
    }
    const dest = renamePath(path, typed);
    if (dest === undefined) {
      return false;
    }
    return dest === path ? true : renameOnDisk(path, dest);
  };
}
