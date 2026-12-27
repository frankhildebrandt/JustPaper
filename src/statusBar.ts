import type { DocumentKind } from "./documentKind";
import { coalesceToFrame } from "./editorEvents";
import type { CaretPosition } from "./markdown/editor";
import { baseName, relativeFromRoot } from "./projectPath";
import { speakingTimeLabel, wordCountLabel } from "./writing/textSize";
import { countWords } from "./writing/words";

const HOME_FOLDER = /^\/(?:Users|home)\/[^/]+(?=\/)/;

type StatusSource = {
  path: () => string | null;
  projectRoot: () => string | null;
  isDirty: () => boolean;
  text: () => string;
  selectedText: () => string;
  caret: () => CaretPosition;
  kind: () => DocumentKind;
  label: () => string;
  isReading: () => boolean;
  isDrafting: () => boolean;
};

type StatusBar = {
  setVisible: (visible: boolean) => void;
  /** Redraws on the next frame; many calls per frame draw once. */
  refresh: () => void;
};

/**
 * Shows where the document lives, whether it is saved, whether deleting is
 * off for a draft, its size, how long it takes to speak, and the caret
 * position in one quiet line below the paper.
 */
export function bindStatusBar(root: HTMLElement, source: StatusSource): StatusBar {
  const path = segment("status-path");
  const saved = segment("status-saved");
  const draft = segment("status-draft");
  const words = segment("status-words");
  const speech = segment("status-speech");
  const caret = segment("status-caret");
  const language = segment("status-language");
  root.replaceChildren(path, saved, draft, words, speech, caret, language);

  /** Words and speaking time, of the selection if there is one. */
  const paintTextSize = (): void => {
    const isProse = source.kind() !== "code";
    const total = isProse ? countWords(source.text()) : 0;
    const selected = isProse ? countWords(source.selectedText()) : 0;
    words.textContent = isProse ? wordCountLabel(total, selected) : "";
    speech.textContent = speakingTimeLabel(selected || total);
  };

  const paint = (): void => {
    if (root.hidden) {
      return;
    }
    const file = source.path();
    path.textContent = location(file, source.projectRoot());
    saved.textContent = saveState(file, source.isDirty());
    path.title = file ?? "";
    draft.textContent = source.isDrafting() && source.kind() !== "code" ? "Entwurf" : "";
    const { line, column } = source.caret();
    caret.textContent = source.isReading() ? "Lesemodus" : `Zeile ${line}, Spalte ${column}`;
    paintTextSize();
    language.textContent = source.label();
  };
  const painter = coalesceToFrame(paint);

  return {
    setVisible: (visible) => {
      root.hidden = !visible;
      painter.schedule();
    },
    refresh: painter.schedule,
  };
}

function segment(className: string): HTMLSpanElement {
  const span = document.createElement("span");
  span.className = className;
  return span;
}

/** The project-relative path behind the project name, or the path from home. */
export function location(path: string | null, root: string | null): string {
  const relative = path !== null && root !== null ? relativeFromRoot(root, path) : undefined;
  if (relative !== undefined && root !== null) {
    return `${baseName(root)} / ${relative}`;
  }
  return path?.replace(HOME_FOLDER, "~") ?? (root === null ? "" : baseName(root));
}

function saveState(path: string | null, dirty: boolean): string {
  if (path === null) {
    return dirty ? "Nicht gespeichert" : "Neues Dokument";
  }
  return dirty ? "Wird gespeichert …" : "Gespeichert";
}
