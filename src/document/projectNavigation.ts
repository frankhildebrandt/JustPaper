import { baseName, isSafeProjectRelative, joinRoot, relativeFromRoot } from "../projectPath";
import { isNotePath } from "../filename";
import { isViewableAsset } from "../safeAssets";
import { resolveTypstInclude } from "../typst/includes";
import { isWikiAssetTarget, resolveWikiLink, wikiCreatePath } from "../wikiLink";
import { isContainedDestination } from "./containment";
import type { FileOps } from "./fileOps";
import { messages } from "./messages";
import type { DialogPort, FileSystemPort, OpenerPort } from "./ports";
import type { ProjectQueries } from "./projectQueries";
import type { Saving } from "./saving";
import type { SessionStore } from "./sessionStore";

const DOCUMENT_START_LINE = 1;

type ProjectNavigation = {
  openProjectFile: (relativePath: string, caretLine?: number) => Promise<void>;
  followWiki: (target: string) => Promise<void>;
  followTypstInclude: (includePath: string) => Promise<void>;
};

type ProjectNavigationDeps = {
  store: SessionStore;
  fs: FileSystemPort;
  dialogs: DialogPort;
  opener: OpenerPort;
  queries: ProjectQueries;
  saving: Saving;
  fileOps: FileOps;
};

/**
 * Follows project links (palette picks, wiki links, Typst includes) without
 * ever leaving the project root, creating missing notes on the way.
 */
export function bindProjectNavigation(deps: ProjectNavigationDeps): ProjectNavigation {
  const { store, fs, dialogs, opener, queries, saving, fileOps } = deps;

  /**
   * Returns `relative` resolved inside the open project, or undefined (after
   * telling the user `refusal`) when it would escape the root.
   */
  const containedPath = async (relative: string, refusal: string): Promise<string | undefined> => {
    const root = store.get().projectRoot;
    if (root === null) {
      return undefined;
    }
    const dest = joinRoot(root, relative);
    if (!isSafeProjectRelative(relative) || !(await isContainedDestination(fs, root, dest))) {
      await dialogs.showError(refusal);
      return undefined;
    }
    return dest;
  };

  /**
   * Opens viewer-safe attachments with the OS; anything else is only revealed
   * in the file manager so a shared project cannot run code on click.
   */
  const openAsset = async (path: string): Promise<void> => {
    try {
      if (isViewableAsset(path)) {
        await opener.openPath(path);
        return;
      }
      await opener.revealPath(path);
      await dialogs.showError(messages.revealedInstead(baseName(path)));
    } catch {
      await dialogs.showError(messages.cannotOpen(baseName(path)));
    }
  };

  const openProjectFile = async (relativePath: string, caretLine?: number): Promise<void> => {
    const dest = await containedPath(relativePath, messages.outsideProject);
    if (dest === undefined) {
      return;
    }
    if (store.get().typstMain !== null && !(await fileOps.ensureEmptyFile(dest))) {
      return;
    }
    await fileOps.switchTo(dest, caretLine ?? DOCUMENT_START_LINE);
  };

  const followExistingWiki = async (relative: string): Promise<void> => {
    const dest = await containedPath(relative, messages.wikiOutsideProject);
    if (dest === undefined) {
      return;
    }
    if (isNotePath(relative)) {
      await fileOps.switchTo(dest);
    } else {
      await openAsset(dest);
    }
  };

  const createWikiNote = async (target: string, root: string): Promise<void> => {
    if (isWikiAssetTarget(target)) {
      await dialogs.showError(messages.cannotOpen(baseName(target)));
      return;
    }
    const absolute = wikiCreatePath(target, root, store.get().path);
    const relative = absolute === undefined ? undefined : relativeFromRoot(root, absolute);
    if (relative === undefined) {
      await dialogs.showError(messages.wikiOutsideProject);
      return;
    }
    const dest = await containedPath(relative, messages.wikiOutsideProject);
    if (dest !== undefined && (await fileOps.ensureEmptyFile(dest))) {
      await fileOps.switchTo(dest);
    }
  };

  const followWiki = async (target: string): Promise<void> => {
    const { projectRoot, path } = store.get();
    if (projectRoot === null) {
      return;
    }
    try {
      await saving.flushPending();
      const [files, assets] = await Promise.all([queries.listFiles(), queries.listAssets()]);
      const from = path === null ? undefined : relativeFromRoot(projectRoot, path);
      const relative = resolveWikiLink(target, files, assets, from);
      await (relative === undefined ? createWikiNote(target, projectRoot) : followExistingWiki(relative));
    } catch {
      await dialogs.showError(messages.projectUnreadable);
    }
  };

  const followTypstInclude = async (includePath: string): Promise<void> => {
    const { projectRoot, path } = store.get();
    const from = projectRoot === null || path === null ? undefined : relativeFromRoot(projectRoot, path);
    const resolved = from === undefined ? undefined : resolveTypstInclude(from, includePath);
    if (resolved === undefined) {
      return;
    }
    const dest = await containedPath(resolved, messages.includeOutsideProject);
    if (dest === undefined) {
      return;
    }
    await saving.flushPending();
    if (await fileOps.ensureEmptyFile(dest)) {
      await fileOps.switchTo(dest);
    }
  };

  return { openProjectFile, followWiki, followTypstInclude };
}
