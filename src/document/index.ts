import {
  applyOpenFolder,
  applyOpenTypstDocument,
  createDocumentSession,
  isDirty,
  type DocumentSession,
} from "../documentSession";
import { bindCaretMemory } from "./caretMemory";
import { bindCloseGuard, createQuitPreparation, type QuitTask } from "./closeGuard";
import { createDefaultPorts } from "./defaultPorts";
import { bindDiskSync } from "./diskSync";
import { createEditorBuffer } from "./editorBuffer";
import { bindFileOps } from "./fileOps";
import { bindLeaving } from "./leaving";
import { bindNavigationHistory } from "./navigationHistory";
import { loadRecents, loadStoredSession, saveRecents } from "./persistence";
import type { DocumentPorts } from "./ports";
import { bindProjectNavigation } from "./projectNavigation";
import { bindProjectQueries } from "./projectQueries";
import { bindRenaming } from "./renaming";
import { bindSaving } from "./saving";
import { createSessionStore } from "./sessionStore";
import { bindTagIndexSync } from "./tagIndexSync";
import type { DocumentBinding, DocumentContent } from "./types";
import { createWriteQueue } from "./writeQueue";

export type { DocumentBinding, SearchHit } from "./types";

type StoredSnapshot = ReturnType<typeof loadStoredSession>;

function initialSession(recents: string[], stored: StoredSnapshot): DocumentSession {
  const session = createDocumentSession(recents);
  if (stored?.typstMain) {
    return applyOpenTypstDocument(session, stored.typstMain);
  }
  return stored?.root ? applyOpenFolder(session, stored.root) : session;
}

function sameRecents(a: DocumentSession, b: DocumentSession): boolean {
  return a.recents.join("\0") === b.recents.join("\0");
}

function sameLocation(a: DocumentSession, b: DocumentSession): boolean {
  return a.path === b.path && sameProject(a, b);
}

function sameProject(a: DocumentSession, b: DocumentSession): boolean {
  return a.projectRoot === b.projectRoot && a.typstMain === b.typstMain;
}

/**
 * Adds `listener` to `listeners` and returns the matching removal.
 */
function addListener<T>(listeners: Set<T>, listener: T): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

type BindOptions = {
  /** Reopen the last file; off when the window was asked to show another one. */
  restore?: boolean;
};

/**
 * Binds New / Open / Save / Save As / rename / recents / project navigation to
 * the editor content. `ports` default to the Tauri runtime, or to inert
 * browser stand-ins outside it.
 */
export function bindDocument(
  content: DocumentContent,
  ports: DocumentPorts = createDefaultPorts(),
  { restore = true }: BindOptions = {},
): DocumentBinding {
  const { fs, fileLock, dialogs, storage } = ports;
  const stored = loadStoredSession(storage);
  const store = createSessionStore(initialSession(loadRecents(storage), stored));
  const buffer = createEditorBuffer(content);
  const history = bindNavigationHistory();
  const carets = bindCaretMemory({ store, storage, buffer });
  const recentsListeners = new Set<() => void>();
  const sessionListeners = new Set<() => void>();
  const switchListeners = new Set<() => void>();
  const stateListeners = new Set<() => void>();

  const queue = createWriteQueue();
  const diskSync = bindDiskSync({
    store,
    fs,
    dialogs,
    buffer,
    history,
    queue,
    fileLock,
    overwrite: (path) => saving.overwrite(path),
    reportUnreadable: (path) => saving.reportUnreadable(path),
  });
  const saving = bindSaving({
    store,
    fs,
    dialogs,
    buffer,
    queue,
    fileLock,
    reconcile: diskSync.reconcile,
    openQuestion: diskSync.openQuestion,
    noteFile: diskSync.noteFile,
  });
  const leaving = bindLeaving({
    store,
    fs,
    dialogs,
    buffer,
    queue,
    saving,
    followRename: diskSync.followRename,
  });
  const queries = bindProjectQueries({ store, fs, project: ports.project, buffer });
  const tags = bindTagIndexSync({ store, fs, queries, buffer });
  const fileOps = bindFileOps({
    store,
    fs,
    dialogs,
    buffer,
    saving,
    leaving,
    carets,
    history,
    onSwitch: () => switchListeners.forEach((listener) => listener()),
  });
  const navigation = bindProjectNavigation({
    store,
    fs,
    dialogs,
    opener: ports.opener,
    queries,
    saving,
    fileOps,
  });
  const rename = bindRenaming({ store, fs, fileLock, dialogs, buffer, queue, saving, history });

  const stopStore = store.subscribe((previous, current) => {
    carets.persist();
    if (!sameRecents(previous, current)) {
      saveRecents(storage, current.recents);
      recentsListeners.forEach((listener) => listener());
    }
    stateListeners.forEach((listener) => listener());
    if (sameLocation(previous, current)) {
      return;
    }
    sessionListeners.forEach((listener) => listener());
    diskSync.follow(current.path);
    if (previous.path === null && isDirty(current, buffer.text())) {
      saving.autosave.schedule();
    }
    if (sameProject(previous, current)) {
      tags.indexOpenFile();
    } else {
      tags.sync();
    }
  });
  tags.sync();

  const stopChange = content.onChange(() => {
    if (buffer.isApplying()) {
      return;
    }
    tags.indexOpenFile();
    if (store.get().path !== null) {
      saving.autosave.schedule();
    }
  });
  const stopCaret = content.onCaretOrDoc(carets.onCaretMoved);

  const prepareToQuit = createQuitPreparation(carets, leaving);
  const quitTasks = new Set<QuitTask>();
  let unlistenClose: (() => void) | undefined;
  void bindCloseGuard(ports.window, leaving, prepareToQuit, quitTasks).then((unlisten) => {
    unlistenClose = unlisten;
  });
  if (restore && stored?.lastFile) {
    void fileOps.restore(stored.lastFile);
  }

  return {
    newDocument: fileOps.newDocument,
    open: fileOps.openDocument,
    openFolder: fileOps.openFolder,
    openTypstDocument: fileOps.openTypstDocument,
    save: saving.save,
    saveAs: () => saving.saveAs(),
    rename,
    openRecent: async (path) => {
      await fileOps.switchTo(path);
    },
    openFile: async (path, caretLine) => {
      await fileOps.switchTo(path, caretLine);
    },
    openRoot: fileOps.openRoot,
    openProjectFile: navigation.openProjectFile,
    followWiki: navigation.followWiki,
    followTypstInclude: navigation.followTypstInclude,
    listFiles: queries.listFiles,
    listAssets: queries.listAssets,
    readNotes: queries.readNotes,
    search: queries.search,
    tagsFor: tags.tagsFor,
    path: () => store.get().path,
    projectRoot: () => store.get().projectRoot,
    typstMain: () => store.get().typstMain,
    recents: () => store.get().recents,
    reloadRecents: () => {
      const session = store.get();
      const next = { ...session, recents: loadRecents(storage) };
      if (!sameRecents(session, next)) {
        store.set(next);
      }
    },
    isDirty: () => isDirty(store.get(), buffer.text()),
    isFileMissing: () => store.get().isFileMissing,
    savesItself: () => {
      const { path, hasSaveFailed } = store.get();
      return path !== null && !hasSaveFailed;
    },
    prepareToQuit,
    addQuitTask: (task) => addListener(quitTasks, task),
    goBack: () => history.hop("back", store.get().path, (path) => fileOps.switchTo(path)),
    goForward: () => history.hop("forward", store.get().path, (path) => fileOps.switchTo(path)),
    onRecentsChange: (listener) => addListener(recentsListeners, listener),
    onSessionChange: (listener) => addListener(sessionListeners, listener),
    onDocumentSwitch: (listener) => addListener(switchListeners, listener),
    onStateChange: (listener) => addListener(stateListeners, listener),
    disconnect: (): void => {
      carets.persist();
      saving.autosave.cancel();
      diskSync.disconnect();
      tags.disconnect();
      stopStore();
      stopChange();
      buffer.disconnect();
      stopCaret();
      unlistenClose?.();
      recentsListeners.clear();
      sessionListeners.clear();
      switchListeners.clear();
      stateListeners.clear();
    },
  };
}
