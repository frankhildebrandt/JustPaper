import { forgetRecent, rememberRecent } from "./recentFiles";
import { dirName } from "./projectPath";

export type DocumentSession = {
  path: string | null;
  lastSaved: string;
  /** Whether the file is gone or out of sight, so that only the editor may still have the text. */
  isMissing: boolean;
  /** Whether the last attempt to save failed. */
  hasSaveFailed: boolean;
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
    isMissing: false,
    hasSaveFailed: false,
    recents,
    projectRoot: null,
    typstMain: null,
  };
}

/**
 * Returns whether the editor holds text that is not on disk: it differs from the
 * last saved snapshot, or the file with that is gone.
 */
export function isDirty(session: DocumentSession, currentText: string): boolean {
  return session.isMissing || currentText !== session.lastSaved;
}

type DiskChangeAction = "ignore" | "reload" | "conflict";

/**
 * Decides how to react to a new disk snapshot of the open file: reload a clean
 * buffer, ignore snapshots we already know, and flag a conflict when both the
 * buffer and the file changed since the last save.
 */
export function diskChangeAction(
  editorText: string,
  lastSaved: string,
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
  return { ...session, path: null, lastSaved: "", isMissing: false, hasSaveFailed: false };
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
    isMissing: false,
    hasSaveFailed: false,
    recents: rememberRecent(session.recents, path),
  };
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
  return { ...session, path, recents, typstMain };
}
