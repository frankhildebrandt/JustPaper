import { defaultKeymap, history, historyKeymap, isolateHistory } from "@codemirror/commands";
import { gotoLine, openSearchPanel } from "@codemirror/search";
import { Compartment, EditorState, type ChangeDesc } from "@codemirror/state";
import { drawSelection, EditorView, keymap } from "@codemirror/view";
import { offsetAtLine } from "../caret";
import { codeExtensions } from "../code/codeExtensions";
import { documentKind, type DocumentKind } from "../documentKind";
import type { HighlightMode } from "../highlightMode";
import type { SectionHeading, SourceRange } from "../highlightRange";
import { createSpellingPort } from "../spelling/spellingPort";
import { revealCaretLine, type TypewriterTarget } from "../typewriter";
import { backendFor } from "./backendFor";
import { loadDocument } from "./documentLoad";
import { draftInput, keepDraft, PICKED_SUGGESTION } from "./draftMode";
import {
  assetBaseField,
  externalImagesField,
  formattedField,
  graphicField,
  highlightModeField,
  kindField,
  pointerSelectingField,
  setAssetBaseEffect,
  setExternalImagesEffect,
  setFormattedEffect,
  setGraphicEffect,
  setHighlightModeEffect,
  setKindEffect,
  setShowMarks,
  setWritingAidsEffect,
  showMarksField,
  writingAidsField,
  type WritingAids,
} from "./editorFields";
import { paperTheme } from "./editorTheme";
import { followRange, type FollowedRange } from "./followedRange";
import { goalColumnField } from "./goalColumn";
import { graphicNavKeymap } from "./graphicArrowNav";
import { applyHeadingCssVars } from "./headingStyle";
import { highlightDecorations } from "./highlightDecorations";
import { linkFollowClick, linkFollowKey, type LinkFollowHandlers } from "./linkFollow";
import { continueListKey } from "./listContinuation";
import { paperMouseSelectionStyle } from "./paperMouseSelection";
import { docSource, trackDocEdits } from "./parsedDoc";
import { proseText } from "./proseText";
import { bindPointerSelectionLock } from "./pointerSelectionLock";
import { rhymeColors, type RhymeFinder } from "./rhymeColors";
import { searchExtensions } from "./search";
import { systemCorrection } from "./spelling/systemCorrection";
import { wholeTextSpelling } from "./spelling/wholeTextSpelling";
import { syntaxDecorations } from "./syntaxDecorations";
import { headingKeymap, toggleTodoKey } from "./syntaxKeymap";
import { tabKey } from "./tabKey";
import { typedWords } from "./typedWords";
import { writingAids } from "./writingAids";

type CaretScreenBox = {
  left: number;
  bottom: number;
};

type LinkHelperKeys = (key: string) => boolean;
type FollowLink = (target: string) => void;

export type TextChange = {
  from: number;
  to?: number;
  insert: string;
};

export type CaretPosition = {
  line: number;
  column: number;
};

export type PaperEditor = {
  /** Adapts syntax, layout, and helpers to the file at `path`. */
  setPath: (path: string | null) => void;
  kind: () => DocumentKind;
  getDocument: () => string;
  getSelection: () => SourceRange;
  getSelectedText: () => string;
  select: (from: number, to: number) => void;
  headings: () => SectionHeading[];
  /** Keeps an eye on the text at `range` while the writer goes on. */
  follow: (range: SourceRange) => FollowedRange;
  /** The text with blanks in place of code and markup. */
  getProse: () => string;
  setDocument: (text: string, caretLine?: number, resetUndo?: boolean) => void;
  getCaretOffset: () => number;
  setCaretOffset: (offset: number) => void;
  caretPosition: () => CaretPosition;
  isSelectionEmpty: () => boolean;
  caretScreenBox: () => CaretScreenBox | null;
  replaceRange: (from: number, to: number, text: string) => void;
  /**
   * Applies changes the writer picked, as one step of the undo history. `caret`
   * is its place in the new text; without one it moves along with the text.
   */
  change: (changes: readonly TextChange[], caret?: number) => void;
  offsetAtClientPoint: (clientX: number, clientY: number) => number | undefined;
  revealCaret: () => void;
  isReading: () => boolean;
  setReading: (reading: boolean) => void;
  isDrafting: () => boolean;
  /** Turns writing without deleting on or off; source code is never affected. */
  setDrafting: (drafting: boolean) => void;
  setFormatted: (formatted: boolean) => void;
  setHighlightMode: (mode: HighlightMode) => void;
  setExternalImages: (enabled: boolean) => void;
  /** Turns the system's spelling and grammar marks on, except in source code. */
  setSpelling: (enabled: boolean) => void;
  setWritingAid: (aid: keyof WritingAids, enabled: boolean) => void;
  /** Colors the words that `find` tells to rhyme; without it, there are no colors. */
  setRhymeFinder: (find: RhymeFinder | undefined) => void;
  setMarkdownGraphic: (enabled: boolean) => void;
  setAssetBase: (dir: string | null, projectRoot?: string | null) => void;
  setLinkHelperKeys: (handler: LinkHelperKeys | undefined) => void;
  setWikiFollow: (handler: FollowLink | undefined) => void;
  setIncludeFollow: (handler: FollowLink | undefined) => void;
  openSearch: () => void;
  openGotoLine: () => void;
  scrollElement: HTMLElement;
  contentElement: HTMLElement;
  /** Places the caret anew after a style moved the text. */
  measure: () => void;
  typewriterTarget: TypewriterTarget;
  onChange: (listener: () => void) => () => void;
  onCaretOrDoc: (listener: () => void) => () => void;
  /** Reports how many words typing added or deleting at the caret took back. */
  onWordsTyped: (listener: (delta: number) => void) => () => void;
  /** Reports a new document kind or a switch between editing, drafting, and reading. */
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
export function bindPaperEditor(
  parent: HTMLElement,
  spellingPort = createSpellingPort(),
): PaperEditor {
  applyHeadingCssVars(parent);
  const editable = new Compartment();
  const undoHistory = new Compartment();
  const codeSupport = new Compartment();
  const spellcheck = new Compartment();
  const rhymes = new Compartment();
  const ownSpelling = spellingPort ? wholeTextSpelling(spellingPort) : [];
  const caretListeners = new Set<() => void>();
  const measureListeners = new Set<() => void>();
  const editListeners = new Set<(changes: ChangeDesc) => void>();
  const changeListeners = new Set<() => void>();
  const surfaceListeners = new Set<() => void>();
  const typedListeners = new Set<(delta: number) => void>();
  const linkHandlers: LinkFollowHandlers = {};
  let linkHelperKeys: LinkHelperKeys | undefined;
  let reading = false;
  let drafting = false;
  let spelling = false;

  const draftsProse = (): boolean => drafting && view.state.field(kindField) !== "code";

  const view: EditorView = new EditorView({
    parent,
    dispatchTransactions: (transactions) =>
      view.update(draftsProse() ? transactions.map(keepDraft) : transactions),
    state: EditorState.create({
      extensions: [
        trackDocEdits(),
        showMarksField,
        pointerSelectingField,
        externalImagesField,
        assetBaseField,
        graphicField,
        kindField,
        formattedField,
        goalColumnField,
        syntaxDecorations,
        rhymes.of([]),
        highlightModeField,
        highlightDecorations,
        writingAidsField,
        writingAids,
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
        EditorView.contentAttributes.of({ "aria-label": "Text" }),
        spellcheck.of(webSpellcheck(false)),
        codeSupport.of([]),
        editable.of(editability(true)),
        paperTheme,
        typedWords((delta) => notify(typedListeners, delta)),
        EditorView.mouseSelectionStyle.of(paperMouseSelectionStyle),
        linkFollowClick(linkHandlers),
        draftInput(draftsProse),
        systemCorrection(),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            notify(editListeners, update.changes);
            notify(changeListeners);
          }
          if (update.docChanged || update.selectionSet) {
            notify(caretListeners);
          }
          if (update.heightChanged || update.viewportChanged) {
            notify(measureListeners);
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

  const spellingSupport = (kind = view.state.field(kindField)) =>
    spelling && kind !== "code" ? [webSpellcheck(true), ownSpelling] : webSpellcheck(false);

  return {
    setPath: (path) => {
      const kind = documentKind(path);
      view.dispatch({
        effects: [
          setKindEffect.of(kind),
          spellcheck.reconfigure(spellingSupport(kind)),
          codeSupport.reconfigure(
            kind === "code" && path !== null ? codeExtensions(path, docSource(view.state.doc)) : [],
          ),
        ],
      });
      notify(surfaceListeners);
    },
    kind: () => view.state.field(kindField),
    getDocument: () => docSource(view.state.doc),
    getSelection: () => {
      const { from, to } = view.state.selection.main;
      return { from, to };
    },
    select: (from, to) => {
      view.dispatch({ selection: { anchor: from, head: to }, scrollIntoView: true });
    },
    getSelectedText: () => {
      const { from, to } = view.state.selection.main;
      return view.state.sliceDoc(from, to);
    },
    headings: () => backendFor(view.state).headings(view.state),
    follow: (range) => followRange(view, range, (listener) => subscribe(editListeners, listener)),
    getProse: () => proseText(view.state),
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
    change: (changes, caret) => {
      if (!reading) {
        const selection = caret === undefined ? undefined : { anchor: caret };
        view.dispatch({
          changes,
          selection,
          userEvent: PICKED_SUGGESTION,
          annotations: isolateHistory.of("full"),
          scrollIntoView: true,
        });
      }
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
    isDrafting: () => drafting,
    setDrafting: (next) => {
      drafting = next;
      notify(surfaceListeners);
    },
    setFormatted: (formatted) => {
      view.dispatch({ effects: setFormattedEffect.of(formatted) });
    },
    setHighlightMode: (mode) => {
      view.dispatch({ effects: setHighlightModeEffect.of(mode) });
    },
    setExternalImages: (enabled) => {
      view.dispatch({ effects: setExternalImagesEffect.of(enabled) });
    },
    setSpelling: (enabled) => {
      spelling = enabled;
      view.dispatch({ effects: spellcheck.reconfigure(spellingSupport()) });
    },
    setWritingAid: (aid, enabled) => {
      const aids = { ...view.state.field(writingAidsField), [aid]: enabled };
      view.dispatch({ effects: setWritingAidsEffect.of(aids) });
    },
    setRhymeFinder: (find) => {
      view.dispatch({ effects: rhymes.reconfigure(find ? rhymeColors(find) : []) });
    },
    setMarkdownGraphic: (enabled) => {
      view.dispatch({ effects: setGraphicEffect.of(enabled) });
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
    contentElement: view.contentDOM,
    measure: () => view.requestMeasure(),
    typewriterTarget: {
      scrollElement: view.scrollDOM,
      contentElement: view.contentDOM,
      isFocused: () => view.hasFocus,
      measureCaretTopPx: () => measureEditorCaretTopPx(view),
      onCaretMoved: onCaretOrDoc,
      onMeasured: (listener) => subscribe(measureListeners, listener),
    },
    onChange: (listener) => subscribe(changeListeners, listener),
    onCaretOrDoc,
    onWordsTyped: (listener) => subscribe(typedListeners, listener),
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
      measureListeners.clear();
      editListeners.clear();
      changeListeners.clear();
      surfaceListeners.clear();
      typedListeners.clear();
      view.destroy();
    },
  };
}

function notify<T extends unknown[]>(listeners: ReadonlySet<(...values: T) => void>, ...values: T): void {
  for (const listener of listeners) {
    listener(...values);
  }
}

/** Adds `listener` and returns the matching removal. */
function subscribe<T>(listeners: Set<T>, listener: T): () => void {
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

/** Whether the web view itself checks what is typed. */
function webSpellcheck(enabled: boolean) {
  return EditorView.contentAttributes.of({ spellcheck: String(enabled) });
}

/**
 * Measures the caret line's Y offset inside the CodeMirror scroller. Where a line
 * wraps, the caret is drawn on the side it came from. Far out of sight nothing
 * is drawn, so there the start of its paragraph has to do.
 */
function measureEditorCaretTopPx(view: EditorView): number {
  const { head, assoc } = view.state.selection.main;
  const top = view.coordsAtPos(head, assoc || 1)?.top ?? view.documentTop + view.lineBlockAt(head).top;
  return top - view.scrollDOM.getBoundingClientRect().top + view.scrollDOM.scrollTop;
}
