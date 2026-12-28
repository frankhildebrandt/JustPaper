import type { DocumentKind } from "./documentKind";
import { coalesceToFrame } from "./editorEvents";
import type { CaretPosition } from "./markdown/editor";
import { baseName, relativeFromRoot } from "./projectPath";
import type { DailyGoal } from "./settings";
import { dailyGoalLabel, wordsToday } from "./writing/dailyWords";
import { speakingTimeLabel, wordCountLabel } from "./writing/textSize";
import { countWords } from "./writing/words";

const HOME_FOLDER = /^\/(?:Users|home)\/[^/]+(?=\/)/;

type StatusSource = {
  path: () => string | null;
  projectRoot: () => string | null;
  isDirty: () => boolean;
  savesItself: () => boolean;
  isFileMissing: () => boolean;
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
  setDailyGoal: (goal: DailyGoal) => void;
  /** Redraws only the daily goal, without counting the text again. */
  refreshDailyGoal: () => void;
};

/**
 * Shows where the document lives, whether it is saved, whether deleting is
 * off for a draft, its size, how long it takes to speak, the daily goal, and
 * the caret position in one quiet line below the paper.
 */
export function bindStatusBar(root: HTMLElement, source: StatusSource): StatusBar {
  const path = segment("status-path");
  const saved = segment("status-saved");
  const draft = segment("status-draft");
  const words = segment("status-words");
  const speech = segment("status-speech");
  const goal = segment("status-goal");
  const caret = segment("status-caret");
  const language = segment("status-language");
  root.replaceChildren(path, saved, draft, words, speech, goal, caret, language);
  let dailyGoal: DailyGoal = 0;

  /** Words and speaking time, of the selection if there is one. */
  const paintTextSize = (): void => {
    const isProse = source.kind() !== "code";
    const total = isProse ? countWords(source.text()) : 0;
    const selected = isProse ? countWords(source.selectedText()) : 0;
    words.textContent = isProse ? wordCountLabel(total, selected) : "";
    speech.textContent = speakingTimeLabel(selected || total);
  };

  const paintDailyGoal = (): void => {
    goal.textContent = dailyGoalLabel(wordsToday(), dailyGoal);
  };

  const paint = (): void => {
    if (root.hidden) {
      return;
    }
    const file = source.path();
    path.textContent = location(file, source.projectRoot());
    saved.textContent = saveState(file, source.isDirty(), source.savesItself(), source.isFileMissing());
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
    setDailyGoal: (next) => {
      dailyGoal = next;
      paintDailyGoal();
    },
    refreshDailyGoal: paintDailyGoal,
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

export function saveState(
  path: string | null,
  isDirty: boolean,
  savesItself: boolean,
  isFileMissing: boolean,
): string {
  if (path === null) {
    return isDirty ? "Nicht gespeichert" : "Neues Dokument";
  }
  if (isFileMissing) {
    return "Datei fehlt";
  }
  if (!savesItself) {
    return "Nicht gespeichert";
  }
  return isDirty ? "Wird gespeichert …" : "Gespeichert";
}
