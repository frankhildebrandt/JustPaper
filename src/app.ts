import { bindAppMenu } from "./appMenu";
import { bindAccount } from "./assistant/account";
import { createAssistant } from "./assistant/assistant";
import { createAssistantPort } from "./assistant/assistantPort";
import { bindAssistantPanel } from "./assistant/panel";
import { bindDailyGoal } from "./dailyGoal";
import { bindDocument, type DocumentBinding } from "./document";
import { documentLabel } from "./documentKind";
import { coalesceToFrame } from "./editorEvents";
import { bindFilenameBar } from "./filenameBar";
import { extractFrontmatterTags } from "./frontmatterTags";
import { filterByQuery } from "./fuzzyMatch";
import { bindHighlightMode } from "./highlightMode";
import { bindLinkHelper, type LinkHelperAnchor } from "./linkHelper";
import { bindLinkHelperController } from "./linkHelperController";
import { bindPaperEditor, type PaperEditor } from "./markdown/editor";
import { documentDir } from "./markdown/imageSrc";
import { openExternalUrl } from "./markdown/openExternalUrl";
import { menuCommands } from "./menu/commandItems";
import { menuSpecs } from "./menu/menuSpecs";
import { shortcutLabel } from "./menu/shortcutLabel";
import type { SubmenuSpec } from "./menu/spec";
import { openOutline } from "./outline";
import { bindPalette, type PaletteBinding } from "./palette";
import { bindParagraphNav } from "./paragraphNav";
import { bindProjectCommands, currentRelative, type ProjectCommands } from "./projectCommands";
import { baseName } from "./projectPath";
import { bindRhymes } from "./rhymes/rhymePanel";
import { isMac } from "./runtime";
import { bindSettings } from "./settings";
import { installSettingsPage } from "./settingsPage";
import { ASSISTANT_SECTION } from "./settingsPage/assistantSection";
import { bindStartHint } from "./startHint";
import { bindStatusBar } from "./statusBar";
import { bindSynonyms } from "./synonyms/synonymPanel";
import { bindTextPanel } from "./textPanel";
import { closePanelWithText, panelCommands } from "./textPanelUse";
import { bindTheme } from "./theme";
import { bindUpdates } from "./updates/bindUpdates";
import { bindViewMode } from "./viewMode";
import {
  applyChromePlatform,
  bindFullscreenClass,
  bindMaximizeClass,
  bindTitleDoubleClick,
  bindTrafficLights,
  bindWindowChrome,
  isWindowsChrome,
} from "./windowChrome";
import type { AppWindows, Opening } from "./windows/appWindows";
import { createSearches } from "./wordHelp/searches";
import { createWordPanel } from "./wordPanel";
import { DAILY_WORDS_KEY } from "./writing/dailyWords";

const CARET_GAP_PX = 4;
const FALLBACK_MIN_PX = 12;
const FALLBACK_LEFT_PX = 24;
const FALLBACK_TOP_PX = 48;

function requiredElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing required element #${id}`);
  }
  return element as T;
}

/**
 * Wires one window: editor, document, palettes, settings, menu, and chrome.
 * `opening` replaces the restored session when the window was asked to show
 * a particular file or folder.
 */
export function startApp(appWindows: AppWindows, opening: Opening | null): void {
  const windows = isWindowsChrome();
  const mac = isMac();
  const paper = requiredElement("paper");
  const host = requiredElement("markdown");
  const editor = bindPaperEditor(host);
  const paragraphNav = bindParagraphNav(requiredElement("paragraph-nav"), editor);
  const paperDoc = bindDocument(
    {
      getText: editor.getDocument,
      setText: editor.setDocument,
      getCaretOffset: editor.getCaretOffset,
      setCaretOffset: editor.setCaretOffset,
      revealCaret: editor.revealCaret,
      focus: editor.focus,
      onChange: editor.onChange,
      onCaretOrDoc: editor.onCaretOrDoc,
    },
    undefined,
    { restore: appWindows.isMain && opening === null },
  );
  const status = bindStatusBar(requiredElement("status-bar"), {
    path: paperDoc.path,
    projectRoot: paperDoc.projectRoot,
    isDirty: paperDoc.isDirty,
    isFileMissing: paperDoc.isFileMissing,
    savesItself: paperDoc.savesItself,
    text: editor.getDocument,
    selectedText: editor.getSelectedText,
    caret: editor.caretPosition,
    kind: editor.kind,
    label: () => documentLabel(paperDoc.path()),
    isReading: editor.isReading,
    isDrafting: editor.isDrafting,
  });
  const filename = installFilenameBar(editor, paperDoc);
  const placeText = (): void => {
    editor.measure();
    filename.layout();
  };
  const searches = createSearches();
  const settings = bindSettings(bindTheme(document.documentElement), {
    viewMode: bindViewMode(host, editor, placeText).setViewMode,
    formatted: editor.setFormatted,
    highlightMode: bindHighlightMode(editor).setHighlightMode,
    paragraphNav: paragraphNav.setEnabled,
    statusBar: status.setVisible,
    markdownGraphic: editor.setMarkdownGraphic,
    externalImages: editor.setExternalImages,
    spelling: editor.setSpelling,
    fillerWords: (on) => editor.setWritingAid("fillerWords", on),
    repeatedWords: (on) => editor.setWritingAid("repeatedWords", on),
    longSentences: (on) => editor.setWritingAid("longSentences", on),
    syllables: (on) => editor.setWritingAid("syllables", on),
    rhymeColors: (on) => editor.setRhymeFinder(on ? searches.stanzaRhymes : undefined),
    dailyGoal: status.setDailyGoal,
  });
  bindDailyGoal(editor, status.refreshDailyGoal);
  editor.setWikiFollow((target) => void paperDoc.followWiki(target));
  editor.setIncludeFollow((target) => void paperDoc.followTypstInclude(target));

  const syncLinkHelper = installLinkHelper(paper, host, editor, paperDoc);
  const palette = bindPalette(
    requiredElement("palette"),
    requiredElement("palette-query"),
    requiredElement("palette-results"),
    editor.focus,
  );
  const project = bindProjectCommands(paperDoc, editor, palette, appWindows.open);
  const updates = bindUpdates(settings, paperDoc, appWindows);
  const assistantPort = createAssistantPort();
  const account = bindAccount(assistantPort, settings);
  const settingsPage = installSettingsPage({
    root: requiredElement("settings"),
    background: [requiredElement("sheet"), requiredElement("link-helper"), requiredElement("text-panel")],
    settings,
    updates,
    account,
    port: assistantPort,
    onFocus: appWindows.onFocus,
    onClose: editor.focus,
  });
  const openAssistantSettings = (): void => {
    void account.refresh();
    settingsPage.open(ASSISTANT_SECTION);
  };
  const textPanelRoot = requiredElement("text-panel");
  const textPanel = bindTextPanel(textPanelRoot, () => resumeWriting(editor));
  keepCaretAbove(textPanelRoot, editor, host);
  const rhymes = bindRhymes(editor, createWordPanel(textPanel, "Reime"), settings, searches.rhymes);
  const synonyms = bindSynonyms(editor, createWordPanel(textPanel, "Synonyme"), settings, searches.synonyms);
  const assistant = createAssistant({
    editor,
    panel: bindAssistantPanel(textPanel),
    port: assistantPort,
    settings,
    findRhymes: searches.stanzaRhymes,
    openSettings: openAssistantSettings,
    openUrl: (url) => void openExternalUrl(url),
  });
  closePanelWithText(textPanel, editor, paperDoc);
  const helpers = panelCommands({ rhymes, synonyms, assistant }, settingsPage.isOpen);
  const specs = (): SubmenuSpec[] =>
    menuSpecs({
      windows,
      mac,
      editor,
      paperDoc,
      project,
      settings,
      appWindows,
      ...helpers,
      openSettings: () => {
        void account.refresh();
        settingsPage.open();
      },
      openAssistantSettings,
      openCommands: () => openCommands(palette, specs, mac),
      openOutline: () => openOutline(palette, editor),
    });
  const menu = bindAppMenu(specs, appWindows);
  const refreshStartHint = installStartHint(editor, paperDoc, project, mac);

  const showDocumentKind = (): void => {
    paper.dataset.kind = editor.kind();
  };
  const reportDocument = coalesceToFrame(() => {
    appWindows.report({
      path: paperDoc.path(),
      title: windowTitle(paperDoc),
      blank: isBlank(paperDoc),
    });
  }).schedule;
  const syncDocument = (): void => {
    editor.setPath(paperDoc.path());
    editor.setAssetBase(documentDir(paperDoc.path()), paperDoc.projectRoot());
    showDocumentKind();
    filename.sync();
    refreshStartHint();
    status.refresh();
    reportDocument();
  };

  paperDoc.onSessionChange(() => {
    syncDocument();
    syncLinkHelper.forgetFiles();
    menu.rebuild();
  });
  paperDoc.onRecentsChange(() => {
    refreshStartHint();
    menu.rebuild();
  });
  paperDoc.onStateChange(status.refresh);
  editor.onCaretOrDoc(status.refresh);
  editor.onChange(() => {
    filename.syncTags();
    refreshStartHint();
    reportDocument();
  });
  editor.onSurfaceChange(() => {
    status.refresh();
    menu.refreshChecks();
  });
  settings.onChange(menu.refreshChecks);
  syncDocument();

  const adoptSharedState = (): void => {
    settings.reload();
    paperDoc.reloadRecents();
  };
  window.addEventListener("storage", ({ key }) => {
    if (key !== DAILY_WORDS_KEY) {
      adoptSharedState();
    }
  });
  appWindows.onFocus(() => {
    adoptSharedState();
    menu.rebuild();
  });

  const show = (next: Opening): void => {
    settingsPage.close();
    void (next.isFolder
      ? paperDoc.openRoot(next.path)
      : paperDoc.openFile(next.path, next.line ?? undefined));
  };
  appWindows.onOpening(show);
  if (opening) {
    show(opening);
  }

  installWindowChrome(paper, filename.layout);
  editor.focus();
}

/**
 * Puts the caret behind the selected passage, so the next key does not
 * replace it.
 */
function resumeWriting(editor: PaperEditor): void {
  editor.setCaretOffset(editor.getSelection().to);
  editor.focus();
}

/** Scrolls the text when the growing panel below it would cover the line with the caret. */
function keepCaretAbove(panel: HTMLElement, editor: PaperEditor, host: HTMLElement): void {
  new ResizeObserver(() => {
    const caret = editor.caretScreenBox();
    if (caret && caret.bottom > host.getBoundingClientRect().bottom) {
      editor.revealCaret();
    }
  }).observe(panel);
}

/** Whether the window still shows an untouched, untitled document. */
function isBlank(paperDoc: DocumentBinding): boolean {
  return paperDoc.path() === null && !paperDoc.isDirty();
}

/** "file — project", so window lists can tell the windows apart. */
function windowTitle(paperDoc: DocumentBinding): string {
  const path = paperDoc.path();
  const root = paperDoc.projectRoot();
  const file = path === null ? "Neues Dokument" : baseName(path);
  return root === null ? file : `${file} — ${baseName(root)}`;
}

/**
 * Opens the command palette with every menu command.
 */
function openCommands(palette: PaletteBinding, specs: () => SubmenuSpec[], mac: boolean): void {
  const commands = menuCommands(specs(), mac);
  palette.open({
    placeholder: "Befehl suchen",
    emptyText: "Kein passender Befehl",
    load: (query) => filterByQuery(commands.map(({ item }) => item), query, ({ title }) => title),
    onPick: (picked) => commands.find(({ item }) => item.id === picked.id)?.run(),
  });
}

/**
 * Shows the file name and its tags above the text and at the top edge.
 */
function installFilenameBar(editor: PaperEditor, paperDoc: DocumentBinding) {
  const targets = (row: string, input: string, tags: string) => ({
    row: requiredElement(row),
    input: requiredElement<HTMLInputElement>(input),
    tags: requiredElement(tags),
  });
  const bar = bindFilenameBar(
    targets("filename-flow-row", "filename", "filename-tags"),
    (name) => paperDoc.rename(name),
    targets("filename-peek-row", "filename-peek", "filename-peek-tags"),
    (heightPx) => {
      requiredElement("paper").style.setProperty("--filename-height", `${heightPx}px`);
    },
  );
  bar.setScroller(editor.scrollElement, editor.contentElement);
  const syncTags = (): void => {
    bar.setTags(editor.kind() === "code" ? [] : extractFrontmatterTags(editor.getDocument()));
  };
  return {
    sync: (): void => {
      bar.setPath(paperDoc.path());
      syncTags();
    },
    syncTags,
    layout: bar.sync,
  };
}

/**
 * Offers project notes while a `[[` link is being typed.
 */
function installLinkHelper(
  paper: HTMLElement,
  host: HTMLElement,
  editor: PaperEditor,
  paperDoc: DocumentBinding,
): { forgetFiles: () => void } {
  const controller = bindLinkHelperController({
    editor,
    hasProject: () => paperDoc.projectRoot() !== null,
    currentPath: () => currentRelative(paperDoc),
    listFiles: paperDoc.listFiles,
    anchor: caretAnchor(paper, host, editor),
    createView: (onPick) =>
      bindLinkHelper(requiredElement("link-helper"), requiredElement("link-helper-results"), onPick),
  });
  const sync = coalesceToFrame(controller.sync).schedule;
  editor.setLinkHelperKeys(controller.handleKey);
  editor.onCaretOrDoc(sync);
  editor.onSurfaceChange(sync);
  editor.onScroll(sync);
  return controller;
}

/**
 * Returns a function that places the link helper just below the caret,
 * relative to the paper, or near the editor's top-left without a caret box.
 */
function caretAnchor(
  paper: HTMLElement,
  host: HTMLElement,
  editor: Pick<PaperEditor, "caretScreenBox">,
): () => LinkHelperAnchor {
  return () => {
    const paperBox = paper.getBoundingClientRect();
    const box = editor.caretScreenBox();
    if (box) {
      return { left: box.left - paperBox.left, top: box.bottom - paperBox.top + CARET_GAP_PX };
    }
    const hostBox = host.getBoundingClientRect();
    return {
      left: Math.max(FALLBACK_MIN_PX, hostBox.left - paperBox.left + FALLBACK_LEFT_PX),
      top: Math.max(FALLBACK_MIN_PX, hostBox.top - paperBox.top + FALLBACK_TOP_PX),
    };
  };
}

/**
 * Shows recent files and the main commands while the sheet is empty.
 */
function installStartHint(
  editor: PaperEditor,
  paperDoc: DocumentBinding,
  project: ProjectCommands,
  mac: boolean,
): () => void {
  const label = (accelerator: string) => shortcutLabel(accelerator, mac);
  return bindStartHint(requiredElement("start-hint"), {
    isBlank: () => isBlank(paperDoc) && editor.getDocument() === "",
    recents: paperDoc.recents,
    openRecent: (path) => void paperDoc.openRecent(path),
    commands: [
      { text: "Datei öffnen", shortcut: label("CmdOrCtrl+O"), run: () => void paperDoc.open() },
      { text: "Ordner öffnen", shortcut: label("Shift+CmdOrCtrl+O"), run: () => void paperDoc.openFolder() },
      { text: "Datei im Projekt suchen", shortcut: label("CmdOrCtrl+P"), run: project.quickOpen },
    ],
    focusText: editor.focus,
  });
}

function installWindowChrome(paper: HTMLElement, onChange: () => void): void {
  applyChromePlatform();
  bindWindowChrome(document.documentElement, requiredElement("window-chrome"), {
    reveal: [requiredElement("filename-peek-row")],
    onChange,
  });
  bindTrafficLights({
    close: requiredElement("window-close"),
    minimize: requiredElement("window-minimize"),
    zoom: requiredElement("window-zoom"),
  });
  bindMaximizeClass(requiredElement("window-zoom"));
  bindTitleDoubleClick(requiredElement("title-drag"));
  bindFullscreenClass(paper);
}
