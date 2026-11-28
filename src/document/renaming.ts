import { applyRename } from "../documentSession";
import { displayName, renamePath, untitledCreatePath } from "../filename";
import { detectLineEnding, toLf, withLineEnding } from "../lineEndings";
import { baseName, relativeFromRoot } from "../projectPath";
import { appendTypstInclude } from "../typst/includes";
import { isCaseOnlyRename } from "../caseRename";
import { writeTextAtomically } from "./atomicWrite";
import type { CaretMemory } from "./caretMemory";
import { messages } from "./messages";
import type { NavigationHistory } from "./navigationHistory";
import type { DialogPort, FileSystemPort } from "./ports";
import type { Saving } from "./saving";
import type { SessionStore } from "./sessionStore";

const UNTITLED_ROOT = "/untitled";

type RenamingDeps = {
  store: SessionStore;
  fs: FileSystemPort;
  dialogs: DialogPort;
  saving: Saving;
  carets: CaretMemory;
  history: NavigationHistory;
};

/**
 * Returns whether `from` and `to` name the same file. Without inode numbers
 * (Windows) a case-only twin is assumed to be the same file, matching NTFS defaults.
 */
async function isSameFile(fs: FileSystemPort, from: string, to: string): Promise<boolean> {
  const [a, b] = await Promise.all([fs.lstat(from), fs.lstat(to)]);
  if (a.ino === null || b.ino === null) {
    return true;
  }
  return a.ino === b.ino && a.dev === b.dev;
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
  const { store, fs, dialogs, saving, carets, history } = deps;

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
      const raw = await fs.readText(typstMain);
      const text = toLf(raw);
      const next = appendTypstInclude(text, mainRelative, newRelative);
      if (next !== text) {
        await writeTextAtomically(fs, typstMain, withLineEnding(next, detectLineEnding(raw)));
      }
    } catch {
      await dialogs.showError(messages.cannotSave(baseName(typstMain)));
    }
  };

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
    if (await fs.exists(dest)) {
      await dialogs.showError(messages.alreadyExists(baseName(dest)));
      return false;
    }
    const saved = await saving.writeTo(dest);
    if (saved) {
      await addIncludeToMain(dest);
    }
    return saved;
  };

  const renameOnDisk = async (from: string, to: string): Promise<boolean> => {
    if (!(await isRenameTargetFree(fs, from, to))) {
      await dialogs.showError(messages.alreadyExists(baseName(to)));
      return false;
    }
    await saving.flushPending();
    try {
      await fs.rename(from, to);
    } catch {
      await dialogs.showError(messages.cannotRename(displayName(from)));
      return false;
    }
    carets.rename(from, to);
    history.rename(from, to);
    store.set(applyRename(store.get(), to));
    return true;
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
