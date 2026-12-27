import type { DocumentKind } from "./documentKind";
import { coalesceToFrame } from "./editorEvents";
import type { CaretPosition } from "./markdown/editor";
import { baseName, relativeFromRoot } from "./projectPath";

const HOME_FOLDER = /^\/(?:Users|home)\/[^/]+(?=\/)/;
const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;

type StatusSource = {
  path: () => string | null;
  projectRoot: () => string | null;
  isDirty: () => boolean;
  text: () => string;
  caret: () => CaretPosition;
  kind: () => DocumentKind;
  label: () => string;
  isReading: () => boolean;
};

type StatusBar = {
  setVisible: (visible: boolean) => void;
  /** Redraws on the next frame; many calls per frame draw once. */
  refresh: () => void;
};

/**
 * Shows where the document lives, whether it is saved, the caret position,
 * and its size in one quiet line below the paper.
 */
export function bindStatusBar(root: HTMLElement, source: StatusSource): StatusBar {
  const path = segment("status-path");
  const saved = segment("status-saved");
  const words = segment("status-words");
  const caret = segment("status-caret");
  const language = segment("status-language");
  root.replaceChildren(path, saved, words, caret, language);

  const paint = (): void => {
    if (root.hidden) {
      return;
    }
    const file = source.path();
    path.textContent = location(file, source.projectRoot());
    saved.textContent = saveState(file, source.isDirty());
    path.title = file ?? "";
    const { line, column } = source.caret();
    caret.textContent = source.isReading() ? "Lesemodus" : `Zeile ${line}, Spalte ${column}`;
    words.textContent = source.kind() === "code" ? "" : wordCountLabel(source.text());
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

/**
 * Counts words for the status line, with the German singular.
 */
export function wordCountLabel(text: string): string {
  const count = text.match(WORD)?.length ?? 0;
  return count === 1 ? "1 Wort" : `${count.toLocaleString("de-DE")} Wörter`;
}
