import { forgetRecent, rememberRecent } from "./recentFiles";
import { dirName } from "./projectPath";

export type DocumentSession = {
  path: string | null;
  /** The text as it is on disk; null when its file is gone. */
  lastSaved: string | null;
  /** Whether the last attempt to save came to nothing or the file is gone for good. */
  hasSaveFailed: boolean;
  /** The text on disk at the time the user put off the question about it; null when none is put off. */
  putOffText: string | null;
  /** Whether the file was gone when it was last looked at. */
  isFileMissing: boolean;
  recents: string[];
  projectRoot: string | null;
  typstMain: string | null;
};

/**
 * Starts an untitled session, optionally restoring recent files.
 */
export function createDocumentSession(recents: string[] = []): DocumentSession {
  return {
    path: null,
    lastSaved: "",
    hasSaveFailed: false,
    putOffText: null,
    isFileMissing: false,
    recents,
    projectRoot: null,
    typstMain: null,
  };
}

/**
 * Returns whether the editor text differs from the last saved snapshot.
 */
export function isDirty(session: DocumentSession, currentText: string): boolean {
  return currentText !== session.lastSaved;
}

type DiskChangeAction = "ignore" | "reload" | "conflict";

/**
 * Decides how to react to a new disk snapshot of the open file: reload a clean
 * buffer, ignore snapshots we already know, and flag a conflict when both the
 * buffer and the file changed since the last save.
 */
export function diskChangeAction(
  editorText: string,
  lastSaved: string | null,
  diskText: string,
): DiskChangeAction {
  if (diskText === editorText || diskText === lastSaved) {
    return "ignore";
  }
  return editorText === lastSaved ? "reload" : "conflict";
}

/**
 * Returns an untitled session that keeps recents and the project root.
 */
export function applyNew(session: DocumentSession): DocumentSession {
  return {
    ...session,
    path: null,
    lastSaved: "",
    hasSaveFailed: false,
    putOffText: null,
    isFileMissing: false,
  };
}

/**
 * Record the on-disk snapshot and path after opening or saving a file.
 */
export function recordSnapshot(
  session: DocumentSession,
  path: string,
  content: string,
): DocumentSession {
  return {
    ...session,
    path,
    lastSaved: content,
    hasSaveFailed: false,
    putOffText: null,
    isFileMissing: false,
    recents: rememberRecent(session.recents, path),
  };
}

/**
 * Notes that saving to `path` came to nothing, if that is still the open file.
 */
export function applySaveFailed(session: DocumentSession, path: string): DocumentSession {
  return session.path === path ? { ...session, hasSaveFailed: true } : session;
}

/**
 * Notes that the user decided neither for the open text nor for `diskText`,
 * which is null when the file could not be read by then.
 */
export function applyPutOff(session: DocumentSession, diskText: string | null): DocumentSession {
  return { ...session, hasSaveFailed: true, putOffText: diskText };
}

/**
 * Marks the open text as unsaved, whatever it is, because its file is gone.
 */
export function applyFileGone(session: DocumentSession): DocumentSession {
  return { ...session, lastSaved: null, hasSaveFailed: true, isFileMissing: true };
}

/**
 * Removes a path from recents, leaving the current document unchanged.
 */
export function applyForgetRecent(session: DocumentSession, path: string): DocumentSession {
  return { ...session, recents: forgetRecent(session.recents, path) };
}

/**
 * Enters project mode with the given root folder.
 */
export function applyOpenFolder(
  session: DocumentSession,
  projectRoot: string,
): DocumentSession {
  return { ...session, projectRoot, typstMain: null };
}

/**
 * Enters a Typst project whose file set is the main document's `#include` graph.
 */
export function applyOpenTypstDocument(
  session: DocumentSession,
  mainPath: string,
): DocumentSession {
  return {
    ...session,
    projectRoot: dirName(mainPath),
    typstMain: mainPath,
  };
}

/**
 * Records an on-disk rename of the open document.
 */
export function applyRename(session: DocumentSession, path: string): DocumentSession {
  const recents = session.path
    ? rememberRecent(forgetRecent(session.recents, session.path), path)
    : rememberRecent(session.recents, path);
  const typstMain = session.typstMain === session.path ? path : session.typstMain;
  return { ...session, path, isFileMissing: false, recents, typstMain };
}
