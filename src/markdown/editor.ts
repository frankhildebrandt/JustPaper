import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { gotoLine, openSearchPanel } from "@codemirror/search";
import { Compartment, EditorState } from "@codemirror/state";
import { drawSelection, EditorView, keymap } from "@codemirror/view";
import { offsetAtLine } from "../caret";
import { codeExtensions } from "../code/codeExtensions";
import { documentKind, type DocumentKind } from "../documentKind";
import type { HighlightMode } from "../highlightMode";
import { revealCaretLine, type TypewriterTarget } from "../typewriter";
import type { TypstFeatures } from "../typst/features";
import { loadDocument } from "./documentLoad";
import {
  assetBaseField,
  featuresField,
  formattedField,
  graphicField,
  highlightModeField,
  kindField,
  pointerSelectingField,
  setAssetBaseEffect,
  setFeaturesEffect,
  setFormattedEffect,
  setGraphicEffect,
  setHighlightModeEffect,
  setKindEffect,
  setShowMarks,
  setTypstFeaturesEffect,
  showMarksField,
  typstFeaturesField,
} from "./editorFields";
import { paperTheme } from "./editorTheme";
import type { MarkdownFeatures } from "./features";
import { goalColumnField } from "./goalColumn";
import { graphicNavKeymap } from "./graphicArrowNav";
import { applyHeadingCssVars } from "./headingStyle";
import { highlightDecorations } from "./highlightDecorations";
import { linkFollowClick, linkFollowKey, type LinkFollowHandlers } from "./linkFollow";
import { continueListKey } from "./listContinuation";
import { paperMouseSelectionStyle } from "./paperMouseSelection";
import { docSource, trackDocEdits } from "./parsedDoc";
import { bindPointerSelectionLock } from "./pointerSelectionLock";
import { searchExtensions } from "./search";
import { syntaxDecorations } from "./syntaxDecorations";
import { headingKeymap, toggleTodoKey } from "./syntaxKeymap";
import { tabKey } from "./tabKey";

type CaretScreenBox = {
  left: number;
  bottom: number;
};

type LinkHelperKeys = (key: string) => boolean;
type FollowLink = (target: string) => void;

export type CaretPosition = {
  line: number;
  column: number;
};

export type PaperEditor = {
  /** Adapts syntax, layout, and helpers to the file at `path`. */
  setPath: (path: string | null) => void;
  kind: () => DocumentKind;
  getDocument: () => string;
  setDocument: (text: string, caretLine?: number, resetUndo?: boolean) => void;
  getCaretOffset: () => number;
  setCaretOffset: (offset: number) => void;
  caretPosition: () => CaretPosition;
  isSelectionEmpty: () => boolean;
  caretScreenBox: () => CaretScreenBox | null;
  replaceRange: (from: number, to: number, text: string) => void;
  offsetAtClientPoint: (clientX: number, clientY: number) => number | undefined;
  revealCaret: () => void;
  isReading: () => boolean;
  setReading: (reading: boolean) => void;
  setFormatted: (formatted: boolean) => void;
  setHighlightMode: (mode: HighlightMode) => void;
  setMarkdownFeatures: (features: MarkdownFeatures) => void;
  setMarkdownGraphic: (enabled: boolean) => void;
  setTypstFeatures: (features: TypstFeatures) => void;
  setAssetBase: (dir: string | null, projectRoot?: string | null) => void;
  setLinkHelperKeys: (handler: LinkHelperKeys | undefined) => void;
  setWikiFollow: (handler: FollowLink | undefined) => void;
  setIncludeFollow: (handler: FollowLink | undefined) => void;
  openSearch: () => void;
  openGotoLine: () => void;
  scrollElement: HTMLElement;
  typewriterTarget: TypewriterTarget;
  onChange: (listener: () => void) => () => void;
  onCaretOrDoc: (listener: () => void) => () => void;
  /** Reports a new document kind or a switch between editing and reading. */
  onSurfaceChange: (listener: () => void) => () => void;
  onScroll: (listener: () => void) => () => void;
  onWheel: (listener: () => void) => () => void;
  focus: () => void;
  destroy: () => void;
};

/**
 * Mounts the paper editor: one CodeMirror view for Markdown, Typst, plain
 * text, and source code. The language backend supplies decorations and links;
 * source files add line numbers and highlighting.
 */
export function bindPaperEditor(parent: HTMLElement): PaperEditor {
  applyHeadingCssVars(parent);
  const editable = new Compartment();
  const undoHistory = new Compartment();
  const codeSupport = new Compartment();
  const caretListeners = new Set<() => void>();
  const changeListeners = new Set<() => void>();
  const surfaceListeners = new Set<() => void>();
  const linkHandlers: LinkFollowHandlers = {};
  let linkHelperKeys: LinkHelperKeys | undefined;
  let reading = false;

  const view = new EditorView({
    parent,
    state: EditorState.create({
      extensions: [
        trackDocEdits(),
        showMarksField,
        pointerSelectingField,
        featuresField,
        typstFeaturesField,
        assetBaseField,
        graphicField,
        kindField,
        formattedField,
        goalColumnField,
        syntaxDecorations,
        highlightModeField,
        highlightDecorations,
        headingKeymap(),
        graphicNavKeymap(),
        undoHistory.of(history()),
        keymap.of([
          linkFollowKey(linkHandlers),
          toggleTodoKey,
          continueListKey,
          tabKey,
          ...defaultKeymap,
          ...historyKeymap,
        ]),
        searchExtensions(),
        drawSelection({ cursorBlinkRate: 2000 }),
        EditorView.lineWrapping,
        EditorState.tabSize.of(4),
        EditorView.contentAttributes.of({ spellcheck: "false", "aria-label": "Text" }),
        codeSupport.of([]),
        editable.of(editability(true)),
        paperTheme,
        EditorView.mouseSelectionStyle.of(paperMouseSelectionStyle),
        linkFollowClick(linkHandlers),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            notify(changeListeners);
          }
          if (update.docChanged || update.selectionSet) {
            notify(caretListeners);
          }
        }),
      ],
    }),
  });

  const selectionLock = bindPointerSelectionLock(view);
  const onLinkHelperKeyDown = (event: KeyboardEvent): void => {
    selectionLock.release();
    if (
      event.key !== "ArrowUp" &&
      event.key !== "ArrowDown" &&
      event.key !== "Enter" &&
      event.key !== "Escape"
    ) {
      return;
    }
    if (!linkHelperKeys?.(event.key)) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  view.contentDOM.addEventListener("keydown", onLinkHelperKeyDown, true);

  const onCaretOrDoc = (listener: () => void): (() => void) => subscribe(caretListeners, listener);

  return {
    setPath: (path) => {
      const kind = documentKind(path);
      view.dispatch({
        effects: [
          setKindEffect.of(kind),
          codeSupport.reconfigure(
            kind === "code" && path !== null ? codeExtensions(path, docSource(view.state.doc)) : [],
          ),
        ],
      });
      notify(surfaceListeners);
    },
    kind: () => view.state.field(kindField),
    getDocument: () => docSource(view.state.doc),
    setDocument: (text, caretLine, resetUndo) =>
      loadDocument(
        view,
        text,
        caretLine === undefined ? undefined : offsetAtLine(text, caretLine),
        resetUndo ? undoHistory : undefined,
      ),
    getCaretOffset: () => view.state.selection.main.head,
    setCaretOffset: (offset) => {
      const caret = Math.min(Math.max(offset, 0), view.state.doc.length);
      view.dispatch({ selection: { anchor: caret } });
    },
    caretPosition: () => {
      const { head } = view.state.selection.main;
      const line = view.state.doc.lineAt(head);
      return { line: line.number, column: head - line.from + 1 };
    },
    isSelectionEmpty: () => view.state.selection.main.empty,
    caretScreenBox: () => {
      if (reading) {
        return null;
      }
      const caret = view.state.selection.main.head;
      const box = view.coordsAtPos(caret) ?? view.coordsAtPos(Math.max(0, caret - 1));
      return box && { left: box.left, bottom: box.bottom };
    },
    replaceRange: (from, to, text) => {
      if (reading) {
        return;
      }
      const insertFrom = Math.max(0, Math.min(from, view.state.doc.length));
      const insertTo = Math.max(insertFrom, Math.min(to, view.state.doc.length));
      view.dispatch({
        changes: { from: insertFrom, to: insertTo, insert: text },
        selection: { anchor: insertFrom + text.length },
      });
    },
    offsetAtClientPoint: (clientX, clientY) =>
      view.posAtCoords({ x: clientX, y: clientY }) ?? undefined,
    revealCaret: () => {
      revealCaretLine(view.scrollDOM, measureEditorCaretTopPx(view));
    },
    isReading: () => reading,
    setReading: (next) => {
      reading = next;
      parent.classList.toggle("is-reading", reading);
      view.dispatch({
        effects: [editable.reconfigure(editability(!reading)), setShowMarks.of(!reading)],
      });
      notify(surfaceListeners);
    },
    setFormatted: (formatted) => {
      view.dispatch({ effects: setFormattedEffect.of(formatted) });
    },
    setHighlightMode: (mode) => {
      view.dispatch({ effects: setHighlightModeEffect.of(mode) });
    },
    setMarkdownFeatures: (features) => {
      view.dispatch({ effects: setFeaturesEffect.of(features) });
    },
    setMarkdownGraphic: (enabled) => {
      view.dispatch({ effects: setGraphicEffect.of(enabled) });
    },
    setTypstFeatures: (features) => {
      view.dispatch({ effects: setTypstFeaturesEffect.of(features) });
    },
    setAssetBase: (dir, projectRoot = null) => {
      view.dispatch({ effects: setAssetBaseEffect.of({ dir, projectRoot }) });
    },
    setLinkHelperKeys: (handler) => {
      linkHelperKeys = handler;
    },
    setWikiFollow: (handler) => {
      linkHandlers.wiki = handler;
    },
    setIncludeFollow: (handler) => {
      linkHandlers.include = handler;
    },
    openSearch: () => {
      openSearchPanel(view);
    },
    openGotoLine: () => {
      gotoLine(view);
    },
    scrollElement: view.scrollDOM,
    typewriterTarget: {
      scrollElement: view.scrollDOM,
      isFocused: () => view.hasFocus,
      measureCaretTopPx: () => measureEditorCaretTopPx(view),
      onCaretMoved: onCaretOrDoc,
    },
    onChange: (listener) => subscribe(changeListeners, listener),
    onCaretOrDoc,
    onSurfaceChange: (listener) => subscribe(surfaceListeners, listener),
    onScroll: (listener) => listen(view.scrollDOM, "scroll", listener),
    onWheel: (listener) =>
      listen(view.scrollDOM, "wheel", listener, { passive: true, capture: true }),
    focus: () => {
      view.focus();
    },
    destroy: () => {
      view.contentDOM.removeEventListener("keydown", onLinkHelperKeyDown, true);
      selectionLock.destroy();
      caretListeners.clear();
      changeListeners.clear();
      surfaceListeners.clear();
      view.destroy();
    },
  };
}

function notify(listeners: ReadonlySet<() => void>): void {
  for (const listener of listeners) {
    listener();
  }
}

/** Adds `listener` and returns the matching removal. */
function subscribe(listeners: Set<() => void>, listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Adds a DOM listener and returns the matching removal. */
function listen(
  element: HTMLElement,
  event: "scroll" | "wheel",
  listener: () => void,
  options?: AddEventListenerOptions,
): () => void {
  element.addEventListener(event, listener, options);
  return () => {
    element.removeEventListener(event, listener, options);
  };
}

/**
 * While reading, neither input nor commands (keymaps, widget clicks) mutate
 * the document. The text stays focusable, so keys still scroll and search.
 */
function editability(enabled: boolean) {
  return [
    EditorView.editable.of(enabled),
    EditorState.readOnly.of(!enabled),
    EditorView.contentAttributes.of(enabled ? {} : { tabindex: "0" }),
  ];
}

/**
 * Measures the caret line's Y offset inside the CodeMirror scroller.
 */
function measureEditorCaretTopPx(view: EditorView): number {
  const coords = view.coordsAtPos(view.state.selection.main.head);
  if (!coords) {
    return parseFloat(getComputedStyle(view.scrollDOM).paddingTop) || 0;
  }
  const scroller = view.scrollDOM.getBoundingClientRect();
  return coords.top - scroller.top + view.scrollDOM.scrollTop;
}
