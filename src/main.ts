import "@fontsource/courier-prime/400.css";
import "@fontsource/courier-prime/400-italic.css";
import "@fontsource/courier-prime/700.css";
import "@fontsource/courier-prime/700-italic.css";
import "./paper.css";
import "./markdown.css";
import "./chrome.css";
import "./settingsPage.css";
import { bindAppMenu } from "./appMenu";
import { bindDocument } from "./document";
import { extractFrontmatterTags } from "./frontmatterTags";
import { bindFilenameBar } from "./filenameBar";
import { bindHighlightMode } from "./highlightMode";
import { bindLinkHelper, type LinkHelperAnchor } from "./linkHelper";
import { bindLinkHelperController } from "./linkHelperController";
import { bindPalette } from "./palette";
import { bindParagraphNav } from "./paragraphNav";
import { bindParserMode, parserModeForPath, type ParserModeBinding } from "./parserMode";
import { documentDir } from "./markdown/imageSrc";
import { bindProjectCommands } from "./projectCommands";
import { bindSettings } from "./settings";
import { installSettingsPage } from "./settingsPage";
import { bindUpdates } from "./updates/bindUpdates";
import { bindViewMode, textareaLayoutHost } from "./viewMode";
import {
  applyChromePlatform,
  bindFullscreenClass,
  bindMaximizeClass,
  bindTitleDoubleClick,
  bindTrafficLights,
  bindWindowChrome,
} from "./windowChrome";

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
 * Returns a function that places the link helper just below the caret,
 * relative to the paper, or near the editor's top-left without a caret box.
 */
function caretAnchor(
  paper: HTMLElement,
  host: HTMLElement,
  parser: Pick<ParserModeBinding, "caretScreenBox">,
): () => LinkHelperAnchor {
  return () => {
    const paperBox = paper.getBoundingClientRect();
    const box = parser.caretScreenBox();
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

window.addEventListener("DOMContentLoaded", () => {
  const editor = requiredElement<HTMLTextAreaElement>("editor");
  const view = bindViewMode(textareaLayoutHost(editor));
  const parser = bindParserMode(editor, requiredElement("markdown"), view);
  const highlight = bindHighlightMode(editor, requiredElement("highlight"), {
    applyHighlightMode: parser.applyHighlightMode,
    onCaretOrDoc: parser.onCaretOrDoc,
    onWheel: parser.onWheel,
  });
  let syncLinkHelper = (): void => undefined;
  const settings = bindSettings(document.documentElement, {
    fontSize: (size) => {
      view.setFontSize(size);
    },
    viewMode: (mode) => {
      view.setViewMode(mode);
    },
    parserMode: (mode) => {
      parser.setParserMode(mode);
      syncLinkHelper();
    },
    highlightMode: (mode) => {
      highlight.setHighlightMode(mode);
    },
    markdownFeatures: (features) => {
      parser.setMarkdownFeatures(features);
    },
    markdownGraphic: (enabled) => {
      parser.setMarkdownGraphic(enabled);
    },
    typstFeatures: (features) => {
      parser.setTypstFeatures(features);
    },
  });
  const paragraphNav = bindParagraphNav(requiredElement("paragraph-nav"), {
    getDocument: parser.getDocument,
    getCaretOffset: parser.getCaretOffset,
    setCaretOffset: parser.setCaretOffset,
    offsetAtClientPoint: parser.offsetAtClientPoint,
    scrollElement: parser.scrollElement,
    onScroll: parser.onScroll,
    revealCaret: parser.revealCaret,
    focus: parser.focus,
    onCaretOrDoc: parser.onCaretOrDoc,
  });
  const paperDoc = bindDocument({
    getText: parser.getDocument,
    setText: parser.setDocument,
    getCaretOffset: parser.getCaretOffset,
    setCaretOffset: parser.setCaretOffset,
    revealCaret: parser.revealCaret,
    focus: parser.focus,
    onChange: parser.onChange,
    onCaretOrDoc: parser.onCaretOrDoc,
  });
  parser.setWikiFollow((target) => {
    void paperDoc.followWiki(target);
  });
  parser.setIncludeFollow((target) => {
    void paperDoc.followTypstInclude(target);
  });
  const applyAssetBase = (): void => {
    parser.setAssetBase(documentDir(paperDoc.path()), paperDoc.projectRoot());
  };
  applyAssetBase();
  const filename = bindFilenameBar(
    {
      row: requiredElement("filename-flow-row"),
      input: requiredElement<HTMLInputElement>("filename"),
      tags: requiredElement("filename-tags"),
    },
    (name) => paperDoc.rename(name),
    {
      row: requiredElement("filename-peek-row"),
      input: requiredElement<HTMLInputElement>("filename-peek"),
      tags: requiredElement("filename-peek-tags"),
    },
    (heightPx) => {
      view.setFilenameHeight(heightPx);
    },
  );
  const syncFilename = (): void => {
    filename.setPath(paperDoc.path());
    filename.setTags(extractFrontmatterTags(parser.getDocument()));
  };
  syncFilename();
  filename.setScroller(view.getHost().layoutElement);
  parser.onChange(() => {
    filename.setTags(extractFrontmatterTags(parser.getDocument()));
  });
  const linkHelper = bindLinkHelperController({
    editor: parser,
    hasProject: () => paperDoc.projectRoot() !== null,
    listFiles: () => paperDoc.listFiles(),
    anchor: caretAnchor(requiredElement("paper"), requiredElement("markdown"), parser),
    createView: (onPick) =>
      bindLinkHelper(requiredElement("link-helper"), requiredElement("link-helper-results"), onPick),
  });
  let syncFrame = 0;
  syncLinkHelper = (): void => {
    cancelAnimationFrame(syncFrame);
    syncFrame = requestAnimationFrame(linkHelper.sync);
  };
  parser.setLinkHelperKeys(linkHelper.handleKey);
  paperDoc.onSessionChange(() => {
    syncFilename();
    applyAssetBase();
    linkHelper.forgetFiles();
    syncLinkHelper();
    const nextMode = parserModeForPath(
      paperDoc.path(),
      parser.getParserMode(),
    );
    if (nextMode !== parser.getParserMode()) {
      settings.setParserMode(nextMode);
    }
  });
  parser.onCaretOrDoc(syncLinkHelper);
  parser.onScroll(syncLinkHelper);
  view.onHostChange(() => {
    filename.setScroller(view.getHost().layoutElement);
  });
  view.onLayoutChange(() => {
    filename.sync();
  });
  const palette = bindPalette(
    requiredElement("palette"),
    requiredElement("palette-query"),
    requiredElement("palette-results"),
  );
  const projectCommands = bindProjectCommands(paperDoc, parser, palette);
  const updates = bindUpdates(settings, paperDoc);
  const settingsPage = installSettingsPage({
    root: requiredElement("settings"),
    background: [requiredElement("sheet"), requiredElement("link-helper")],
    settings,
    updates,
    onClose: parser.focus,
  });
  void bindAppMenu(
    view,
    parser,
    highlight,
    paragraphNav,
    paperDoc,
    projectCommands,
    settings,
    settingsPage.open,
  );
  applyChromePlatform();
  bindWindowChrome(document.documentElement, requiredElement("window-chrome"), {
    reveal: [requiredElement("filename-peek-row")],
    onChange: () => {
      filename.sync();
    },
  });
  bindTrafficLights({
    close: requiredElement("window-close"),
    minimize: requiredElement("window-minimize"),
    zoom: requiredElement("window-zoom"),
  });
  bindMaximizeClass(requiredElement("window-zoom"));
  bindTitleDoubleClick(requiredElement("title-drag"));
  bindFullscreenClass(requiredElement("paper"));
});
