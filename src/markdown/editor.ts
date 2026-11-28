import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { Compartment, EditorState } from "@codemirror/state";
import { drawSelection, EditorView, keymap } from "@codemirror/view";
import { offsetAtLine } from "../caret";
import type { HighlightMode } from "../highlightMode";
import { revealCaretLine, type TypewriterTarget } from "../typewriter";
import type { TypstFeatures } from "../typst/features";
import {
  loadDocument,
  replaceDocumentWithFreshHistory,
} from "./documentLoad";
import {
  assetBaseField,
  featuresField,
  graphicField,
  highlightModeField,
  languageField,
  pointerSelectingField,
  setAssetBaseEffect,
  setFeaturesEffect,
  setGraphicEffect,
  setHighlightModeEffect,
  setLanguageEffect,
  setShowMarks,
  setTypstFeaturesEffect,
  showMarksField,
  typstFeaturesField,
  type PaperLanguage,
} from "./editorFields";
import { paperTheme } from "./editorTheme";
import type { MarkdownFeatures } from "./features";
import { goalColumnField } from "./goalColumn";
import { graphicNavKeymap } from "./graphicArrowNav";
import { applyHeadingCssVars } from "./headingStyle";
import { highlightDecorations } from "./highlightDecorations";
import {
  linkFollowClick,
  linkFollowKey,
  type LinkFollowHandlers,
} from "./linkFollow";
import { paperMouseSelectionStyle } from "./paperMouseSelection";
import { docSource, trackDocEdits } from "./parsedDoc";
import { bindPointerSelectionLock } from "./pointerSelectionLock";
import { syntaxDecorations } from "./syntaxDecorations";
import { headingKeymap, toggleTodoKey } from "./syntaxKeymap";

export type { PaperLanguage } from "./editorFields";
export type PaperSurface = "edit" | "view";

export type MarkdownSurface = PaperSurface;

export type CaretScreenBox = {
  left: number;
  bottom: number;
};

export type MarkdownEditor = {
  getDocument: () => string;
  setDocument: (text: string, caretLine?: number, resetUndo?: boolean) => void;
  getCaretOffset: () => number;
  setCaretOffset: (offset: number) => void;
  isSelectionEmpty: () => boolean;
  caretScreenBox: () => CaretScreenBox | null;
  replaceRange: (from: number, to: number, text: string) => void;
  offsetAtClientPoint: (clientX: number, clientY: number) => number | undefined;
  revealCaret: () => void;
  setSurface: (surface: PaperSurface) => void;
  setLanguage: (language: PaperLanguage) => void;
  setHighlightMode: (mode: HighlightMode) => void;
  setFeatures: (features: MarkdownFeatures) => void;
  setTypstFeatures: (features: TypstFeatures) => void;
  setAssetBase: (dir: string | null, projectRoot?: string | null) => void;
  setGraphic: (enabled: boolean) => void;
  setLinkHelperKeys: (handler: ((key: string) => boolean) | undefined) => void;
  layoutElement: HTMLElement;
  typewriterTarget: TypewriterTarget;
  onChange: (listener: () => void) => () => void;
  setWikiFollow: (handler: ((target: string) => void) | undefined) => void;
  setIncludeFollow: (handler: ((target: string) => void) | undefined) => void;
  focus: () => void;
  destroy: () => void;
};

/**
 * Mounts the paper editor: CodeMirror with markdown or Typst syntax
 * decorations from the language backend, graphic widgets, typewriter
 * scrolling hooks and link following.
 */
export function bindMarkdownEditor(parent: HTMLElement): MarkdownEditor {
  applyHeadingCssVars(parent);
  const editable = new Compartment();
  const undoHistory = new Compartment();
  const caretListeners = new Set<() => void>();
  const changeListeners = new Set<() => void>();
  const linkHandlers: LinkFollowHandlers = {};
  let linkHelperKeys: ((key: string) => boolean) | undefined;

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
        languageField,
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
          ...defaultKeymap,
          ...historyKeymap,
        ]),
        drawSelection({ cursorBlinkRate: 2000 }),
        EditorView.lineWrapping,
        EditorState.tabSize.of(4),
        EditorView.contentAttributes.of({ spellcheck: "false" }),
        editable.of(surfaceEditability(true)),
        paperTheme,
        EditorView.mouseSelectionStyle.of(paperMouseSelectionStyle),
        linkFollowClick(linkHandlers),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            for (const listener of changeListeners) {
              listener();
            }
          }
          if (update.docChanged || update.selectionSet) {
            for (const listener of caretListeners) {
              listener();
            }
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

  const typewriterTarget: TypewriterTarget = {
    scrollElement: view.scrollDOM,
    isFocused: () => view.hasFocus,
    measureCaretTopPx: () => measureMarkdownCaretTopPx(view),
    onCaretMoved: (handler: () => void): (() => void) => {
      caretListeners.add(handler);
      return () => {
        caretListeners.delete(handler);
      };
    },
  };

  return {
    getDocument: () => docSource(view.state.doc),
    setDocument: (
      text: string,
      caretLine?: number,
      resetUndo = false,
    ): void => {
      const caret =
        caretLine === undefined
          ? undefined
          : offsetAtLine(text, caretLine);
      if (resetUndo) {
        replaceDocumentWithFreshHistory(view, undoHistory, text, caret);
        return;
      }
      loadDocument(view, text, caret);
    },
    getCaretOffset: () => view.state.selection.main.head,
    setCaretOffset: (offset: number): void => {
      const caret = Math.min(Math.max(offset, 0), view.state.doc.length);
      view.dispatch({ selection: { anchor: caret } });
    },
    isSelectionEmpty: (): boolean => view.state.selection.main.empty,
    caretScreenBox: (): CaretScreenBox | null => {
      const caret = view.state.selection.main.head;
      const box =
        view.coordsAtPos(caret) ??
        view.coordsAtPos(Math.max(0, caret - 1));
      if (!box) {
        return null;
      }
      return { left: box.left, bottom: box.bottom };
    },
    replaceRange: (from: number, to: number, text: string): void => {
      const insertFrom = Math.max(0, Math.min(from, view.state.doc.length));
      const insertTo = Math.max(
        insertFrom,
        Math.min(to, view.state.doc.length),
      );
      view.dispatch({
        changes: { from: insertFrom, to: insertTo, insert: text },
        selection: { anchor: insertFrom + text.length },
      });
    },
    offsetAtClientPoint: (clientX: number, clientY: number): number | undefined => {
      return view.posAtCoords({ x: clientX, y: clientY }) ?? undefined;
    },
    revealCaret: (): void => {
      revealCaretLine(view.scrollDOM, measureMarkdownCaretTopPx(view));
    },
    setSurface: (surface: PaperSurface): void => {
      const showMarks = surface === "edit";
      view.dispatch({
        effects: [
          editable.reconfigure(surfaceEditability(showMarks)),
          setShowMarks.of(showMarks),
        ],
      });
    },
    setLanguage: (language: PaperLanguage): void => {
      view.dispatch({ effects: setLanguageEffect.of(language) });
    },
    setHighlightMode: (mode: HighlightMode): void => {
      view.dispatch({ effects: setHighlightModeEffect.of(mode) });
    },
    setFeatures: (features: MarkdownFeatures): void => {
      view.dispatch({ effects: setFeaturesEffect.of(features) });
    },
    setTypstFeatures: (features: TypstFeatures): void => {
      view.dispatch({ effects: setTypstFeaturesEffect.of(features) });
    },
    setAssetBase: (dir: string | null, projectRoot: string | null = null): void => {
      view.dispatch({ effects: setAssetBaseEffect.of({ dir, projectRoot }) });
    },
    setGraphic: (enabled: boolean): void => {
      view.dispatch({ effects: setGraphicEffect.of(enabled) });
    },
    layoutElement: view.scrollDOM,
    typewriterTarget,
    onChange: (listener: () => void): (() => void) => {
      changeListeners.add(listener);
      return () => {
        changeListeners.delete(listener);
      };
    },
    setWikiFollow: (handler): void => {
      linkHandlers.wiki = handler;
    },
    setIncludeFollow: (handler): void => {
      linkHandlers.include = handler;
    },
    setLinkHelperKeys: (handler): void => {
      linkHelperKeys = handler;
    },
    focus: () => {
      view.focus();
    },
    destroy: () => {
      view.contentDOM.removeEventListener(
        "keydown",
        onLinkHelperKeyDown,
        true,
      );
      selectionLock.destroy();
      caretListeners.clear();
      changeListeners.clear();
      view.destroy();
    },
  };
}

/**
 * Edit surface is editable; View is read-only, so neither input nor commands
 * (keymaps, widget clicks) mutate the document there.
 */
function surfaceEditability(editable: boolean) {
  return [
    EditorView.editable.of(editable),
    EditorState.readOnly.of(!editable),
  ];
}

/**
 * Measures the caret line's Y offset inside the CodeMirror scroller.
 */
function measureMarkdownCaretTopPx(view: EditorView): number {
  const coords = view.coordsAtPos(view.state.selection.main.head);
  if (!coords) {
    return parseFloat(getComputedStyle(view.scrollDOM).paddingTop) || 0;
  }
  const scroller = view.scrollDOM.getBoundingClientRect();
  return coords.top - scroller.top + view.scrollDOM.scrollTop;
}
