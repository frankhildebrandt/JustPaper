import { isolateHistory } from "@codemirror/commands";
import type { EditorView } from "@codemirror/view";
import { separator, type ActionEntry, type MenuEntry } from "../../menu/spec";
import type { SpellingIssue, SpellingPort } from "../../spelling/spellingPort";
import type { SpellingMarks } from "./spellingMarks";

/**
 * Lists what the writer can do about `issue`: replace it, teach the system a
 * word, or ignore it.
 */
export async function correctionEntries(
  view: EditorView,
  marks: SpellingMarks,
  port: SpellingPort,
  issue: SpellingIssue,
): Promise<MenuEntry[]> {
  const passage = view.state.sliceDoc(issue.from, issue.to);
  const corrections = await correctionsOf(view, port, issue);
  const replacements = corrections.map((correction, index) =>
    entry(`spelling-correction-${index}`, correction, () => correct(view, issue, passage, correction)),
  );
  return [
    ...(issue.message === null ? [] : [note("spelling-message", issue.message)]),
    ...(replacements.length > 0 ? replacements : [note("spelling-none", "Keine Vorschläge")]),
    separator,
    ...(issue.kind === "spelling"
      ? [entry("spelling-learn", "Lernen", () => void marks.learn(passage))]
      : []),
    entry("spelling-ignore", "Ignorieren", () => marks.ignore(issue)),
  ];
}

/** Grammar brings its corrections along; for a word the system is asked now. */
async function correctionsOf(
  { state }: EditorView,
  port: SpellingPort,
  { kind, from, to, corrections }: SpellingIssue,
): Promise<string[]> {
  if (kind === "grammar") {
    return corrections;
  }
  const line = state.doc.lineAt(from);
  return port.guesses(line.text, from - line.from, to - line.from).catch(() => []);
}

/** Replaces the passage as one step of the undo history, unless it changed meanwhile. */
function correct(view: EditorView, { from, to }: SpellingIssue, passage: string, correction: string): void {
  if (view.state.sliceDoc(from, to) !== passage) {
    return;
  }
  view.dispatch({
    changes: { from, to, insert: correction },
    selection: { anchor: from + correction.length },
    annotations: isolateHistory.of("full"),
    userEvent: "input.spelling",
  });
}

function entry(id: string, text: string, run: () => void): ActionEntry {
  return { kind: "action", id, text, run };
}

/** A line that only informs. */
function note(id: string, text: string): ActionEntry {
  return { kind: "action", id, text, enabled: false };
}
