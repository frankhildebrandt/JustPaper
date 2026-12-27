import { onTextareaCaret } from "./editorEvents";
import { linesPerPage, offsetAfterPage, offsetAtLine } from "./caret";
import { bindMarkdownEditor } from "./markdown/editor";
import type { MarkdownFeatures } from "./markdown/features";
import type { TypstFeatures } from "./typst/features";
import type { HighlightMode } from "./highlightMode";
import { LINE_CAPACITY } from "./pageLayout";
import { measureCaretTopPx, revealCaretLine, textareaOffsetAtClientPoint } from "./typewriter";
import { textareaLayoutHost, type ViewModeBinding } from "./viewMode";
import { wikiLinkAt } from "./wikiLink";
import { baseName } from "./projectPath";

export type ParserMode = "plain" | "markdownEdit" | "markdownView" | "typstEdit" | "typstView";

const DEFAULT_PARSER_MODE: ParserMode = "plain";

/**
 * Maps a file path onto the current edit/view surface, leaving Nur Text alone.
 */
export function parserModeForPath(path: string | null, current: ParserMode): ParserMode {
  if (current === "plain" || path === null) {
    return current;
  }
  const extension = pathExtension(path);
  const view = current === "markdownView" || current === "typstView";
  if (extension === "typ") {
    return view ? "typstView" : "typstEdit";
  }
  if (extension === "md") {
    return view ? "markdownView" : "markdownEdit";
  }
  return current;
}

function pathExtension(path: string): string {
  const name = baseName(path);
  const dot = name.lastIndexOf(".");
  if (dot <= 0) {
    return "";
  }
  return name.slice(dot + 1).toLowerCase();
}

export type ParserModeBinding = {
  getParserMode: () => ParserMode;
  setParserMode: (mode: ParserMode) => void;
  getDocument: () => string;
  setDocument: (text: string, caretLine?: number, resetUndo?: boolean) => void;
  getCaretOffset: () => number;
  setCaretOffset: (offset: number) => void;
  isSelectionEmpty: () => boolean;
  caretScreenBox: () => { left: number; bottom: number } | null;
  replaceRange: (from: number, to: number, text: string) => void;
  setLinkHelperKeys: (handler: ((key: string) => boolean) | undefined) => void;
  offsetAtClientPoint: (clientX: number, clientY: number) => number | undefined;
  scrollElement: () => HTMLElement;
  onScroll: (listener: () => void) => () => void;
  onWheel: (listener: () => void) => () => void;
  revealCaret: () => void;
  onChange: (listener: () => void) => () => void;
  onCaretOrDoc: (listener: () => void) => () => void;
  setWikiFollow: (handler: ((target: string) => void) | undefined) => void;
  setIncludeFollow: (handler: ((target: string) => void) | undefined) => void;
  applyHighlightMode: (mode: HighlightMode) => void;
  setMarkdownFeatures: (features: MarkdownFeatures) => void;
  setMarkdownGraphic: (enabled: boolean) => void;
  setTypstFeatures: (features: TypstFeatures) => void;
  setAssetBase: (dir: string | null, projectRoot?: string | null) => void;
  focus: () => void;
  disconnect: () => void;
};

/**
 * Switches between the plaintext textarea and the markdown CodeMirror surface.
 */
export function bindParserMode(
  textarea: HTMLTextAreaElement,
  markdownParent: HTMLElement,
  view: Pick<ViewModeBinding, "setHost">,
): ParserModeBinding {
  const markdown = bindMarkdownEditor(markdownParent);
  const plainHost = textareaLayoutHost(textarea);
  markdownParent.hidden = true;
  const changeListeners = new Set<() => void>();
  let wikiFollow: ((target: string) => void) | undefined;

  let mode: ParserMode = DEFAULT_PARSER_MODE;
  // A file can be replaced while CodeMirror is hidden. Its history then
  // belongs to another document, even if both files contain identical text.
  let resetHistoryOnReturn = false;

  const notifyChange = (): void => {
    for (const listener of changeListeners) {
      listener();
    }
  };

  const followWikiAt = (offset: number): boolean => {
    const link = wikiLinkAt(textarea.value, offset);
    if (!link || !wikiFollow) {
      return false;
    }
    wikiFollow(link.target);
    return true;
  };

  const setParserMode = (next: ParserMode): void => {
    if (next === mode) return;
    if (next === "plain") {
      const caret = markdown.getCaretOffset();
      textarea.value = markdown.getDocument();
      textarea.setSelectionRange(caret, caret);
      markdownParent.hidden = true;
      textarea.hidden = false;
      mode = next;
      view.setHost(plainHost);
      textarea.focus();
      return;
    }

    if (mode === "plain") {
      markdown.setDocument(textarea.value, textarea.selectionStart, resetHistoryOnReturn);
      resetHistoryOnReturn = false;
    }
    const readOnly = next === "markdownView" || next === "typstView";
    const language = next === "typstEdit" || next === "typstView" ? "typst" : "markdown";
    mode = next;
    textarea.hidden = true;
    markdownParent.hidden = false;
    markdownParent.classList.toggle("is-view", readOnly);
    markdown.setSurface(language, readOnly ? "view" : "edit");
    view.setHost({
      layoutElement: markdown.layoutElement,
      typewriter: readOnly ? undefined : markdown.typewriterTarget,
    });
    if (!readOnly) markdown.focus();
  };

  const onPlainClick = (event: MouseEvent): void => {
    if (!event.metaKey && !event.ctrlKey) {
      return;
    }
    followWikiAt(textarea.selectionStart);
  };
  const onPlainKeyDown = (event: KeyboardEvent): void => {
    if (event.key === "PageDown" || event.key === "PageUp") {
      event.preventDefault();
      const direction = event.key === "PageDown" ? 1 : -1;
      const lineHeightPx = parseFloat(getComputedStyle(textarea).lineHeight);
      const next = offsetAfterPage(
        textarea.value,
        textarea.selectionEnd,
        direction,
        linesPerPage(textarea.clientHeight, lineHeightPx),
        LINE_CAPACITY,
      );
      textarea.setSelectionRange(next, next);
      return;
    }
    if (event.key !== "Enter" || (!event.metaKey && !event.ctrlKey)) {
      return;
    }
    if (followWikiAt(textarea.selectionStart)) {
      event.preventDefault();
    }
  };
  textarea.addEventListener("input", notifyChange);
  textarea.addEventListener("click", onPlainClick);
  textarea.addEventListener("keydown", onPlainKeyDown);
  const stopMarkdownChange = markdown.onChange(() => {
    // Synchronising the hidden editor is not a user edit or an autosave.
    if (mode !== "plain") notifyChange();
  });

  const getDocument = (): string =>
    mode === "plain" ? textarea.value : markdown.getDocument();

  const setDocument = (text: string, caretLine?: number, resetUndo = false): void => {
    const caret = caretLine === undefined ? undefined : offsetAtLine(text, caretLine);
    if (mode === "plain") {
      resetHistoryOnReturn ||= resetUndo;
      textarea.value = text;
      if (caret !== undefined) {
        textarea.setSelectionRange(caret, caret);
      }
      return;
    }
    markdown.setDocument(text, caret, resetUndo);
  };

  const getCaretOffset = (): number =>
    mode === "plain" ? textarea.selectionStart : markdown.getCaretOffset();

  const setCaretOffset = (offset: number): void => {
    if (mode === "plain") {
      const caret = Math.min(Math.max(offset, 0), textarea.value.length);
      textarea.setSelectionRange(caret, caret);
      return;
    }
    markdown.setCaretOffset(offset);
  };

  const revealCaret = (): void => {
    if (mode === "plain") {
      revealCaretLine(textarea, measureCaretTopPx(textarea));
      return;
    }
    markdown.revealCaret();
  };

  const offsetAtClientPoint = (clientX: number, clientY: number): number | undefined => {
    if (mode === "plain") {
      return textareaOffsetAtClientPoint(textarea, clientY);
    }
    return markdown.offsetAtClientPoint(clientX, clientY);
  };

  const scrollElement = (): HTMLElement =>
    mode === "plain" ? textarea : markdown.layoutElement;

  const editableSurface = () =>
    mode === "markdownEdit" || mode === "typstEdit" ? markdown : undefined;

  const focus = (): void => {
    if (mode === "plain") {
      textarea.focus();
      return;
    }
    markdown.focus();
  };

  function listenOnSurfaces(
    event: "scroll" | "wheel",
    listener: () => void,
    options?: AddEventListenerOptions,
  ): () => void {
    const surfaces = [textarea, markdown.layoutElement];
    for (const surface of surfaces) surface.addEventListener(event, listener, options);
    return () => {
      for (const surface of surfaces) surface.removeEventListener(event, listener, options);
    };
  }

  return {
    getParserMode: () => mode,
    setParserMode,
    getDocument,
    setDocument,
    getCaretOffset,
    setCaretOffset,
    isSelectionEmpty: (): boolean => {
      if (mode === "plain") {
        return textarea.selectionStart === textarea.selectionEnd;
      }
      return markdown.isSelectionEmpty();
    },
    caretScreenBox: () => editableSurface()?.caretScreenBox() ?? null,
    replaceRange: (from, to, text) => editableSurface()?.replaceRange(from, to, text),
    setLinkHelperKeys: markdown.setLinkHelperKeys,
    offsetAtClientPoint,
    scrollElement,
    onScroll: (listener) => listenOnSurfaces("scroll", listener),
    onWheel: (listener) =>
      listenOnSurfaces("wheel", listener, { passive: true, capture: true }),
    revealCaret,
    onChange: (listener: () => void): (() => void) => {
      changeListeners.add(listener);
      return () => {
        changeListeners.delete(listener);
      };
    },
    onCaretOrDoc: (listener: () => void): (() => void) => {
      const stopPlain = onTextareaCaret(textarea, () => {
        if (mode === "plain") listener();
      });
      const stopMarkdown = markdown.typewriterTarget.onCaretMoved(() => {
        if (mode !== "plain") listener();
      });
      return () => {
        stopPlain();
        stopMarkdown();
      };
    },
    setWikiFollow: (handler): void => {
      wikiFollow = handler;
      markdown.setWikiFollow(handler);
    },
    setIncludeFollow: markdown.setIncludeFollow,
    applyHighlightMode: markdown.setHighlightMode,
    setMarkdownFeatures: markdown.setFeatures,
    setMarkdownGraphic: markdown.setGraphic,
    setTypstFeatures: markdown.setTypstFeatures,
    setAssetBase: markdown.setAssetBase,
    focus,
    disconnect: (): void => {
      textarea.removeEventListener("input", notifyChange);
      textarea.removeEventListener("click", onPlainClick);
      textarea.removeEventListener("keydown", onPlainKeyDown);
      stopMarkdownChange();
      markdown.destroy();
    },
  };
}
