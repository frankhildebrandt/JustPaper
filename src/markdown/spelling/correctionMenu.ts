import { isolateHistory } from "@codemirror/commands";
import type { EditorView } from "@codemirror/view";
import type { PopUpEntry } from "../../menu/popUpMenu";
import { separator, type ActionEntry } from "../../menu/spec";
import type { SpellingPort } from "../../spelling/spellingPort";
import type { MarkedIssue, SpellingMarks } from "./spellingMarks";

/**
 * Lists what the writer can do about `issue`: replace it, teach the system a
 * word, or ignore it. A choice does nothing once its paragraph has changed.
 */
export async function correctionEntries(
  view: EditorView,
  marks: SpellingMarks,
  port: SpellingPort,
  issue: MarkedIssue,
): Promise<PopUpEntry[]> {
  const choice = (id: string, text: string, act: () => void): ActionEntry => ({
    kind: "action",
    id,
    text,
    run: () => {
      if (marks.isCurrent(issue.line)) {
        act();
      }
    },
  });
  const corrections = await correctionsOf(port, issue);
  const replacements = corrections.map((correction, index) =>
    choice(`spelling-correction-${index}`, correction, () => correct(view, issue, correction)),
  );
  const word = issue.line.text.slice(issue.from - issue.line.from, issue.to - issue.line.from);
  return [
    ...(issue.message === null ? [] : [note("spelling-message", issue.message)]),
    ...(replacements.length > 0 ? replacements : [note("spelling-none", "Keine Vorschläge")]),
    separator,
    ...(issue.kind === "spelling"
      ? [choice("spelling-learn", "Lernen", () => void marks.learn(word))]
      : []),
    choice("spelling-ignore", "Ignorieren", () => marks.ignore(issue)),
  ];
}

/** Grammar brings its corrections along; for a word the system is asked now. */
async function correctionsOf(
  port: SpellingPort,
  { kind, from, to, line, corrections }: MarkedIssue,
): Promise<string[]> {
  return kind === "grammar"
    ? corrections
    : port.guesses(line.text, from - line.from, to - line.from).catch(() => []);
}

/** Replaces the passage as one step of the undo history. */
function correct(view: EditorView, { from, to }: MarkedIssue, correction: string): void {
  view.dispatch({
    changes: { from, to, insert: correction },
    selection: { anchor: from + correction.length },
    annotations: isolateHistory.of("full"),
    userEvent: "input.spelling",
  });
}

/** A line that only informs. */
function note(id: string, text: string): ActionEntry {
  return { kind: "action", id, text, enabled: false };
}
