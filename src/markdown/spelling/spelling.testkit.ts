import type { EditorView } from "@codemirror/view";
import { vi } from "vitest";
import type { PopUpEntry } from "../../menu/popUpMenu";
import type { SpellingIssue, SpellingPort } from "../../spelling/spellingPort";
import { mountEditor } from "../editor.testkit";

/** As long as the writer must pause before the text is checked. */
export const PAUSE_MS = 400;

/** An answer of the system that the test gives when it wants to. */
export function lateAnswer<T>() {
  let give: (answer: T) => void = () => undefined;
  const promise = new Promise<T>((resolve) => (give = resolve));
  return { promise, give };
}

/** Calls every word with "xx" misspelled and "are a" bad grammar. */
function issuesIn(text: string, learned: ReadonlySet<string>): SpellingIssue[] {
  const spelling = [...text.matchAll(/\p{L}*xx\p{L}*/gu)]
    .filter(([word]) => !learned.has(word))
    .map(({ index, 0: word }) => issue("spelling", index, word));
  const grammar = [...text.matchAll(/are(?= a)/g)].map(({ index, 0: word }) => ({
    ...issue("grammar", index, word),
    message: "Passt nicht.",
    corrections: ["is"],
  }));
  return [...spelling, ...grammar];
}

export function issue(kind: SpellingIssue["kind"], from: number, word: string): SpellingIssue {
  return { kind, from, to: from + word.length, message: null, corrections: [] };
}

export function mountSpelling(document: string, path = "rede.md") {
  const learned = new Set<string>();
  const menus: PopUpEntry[][] = [];
  const port = {
    check: vi.fn(async (texts: string[]) => texts.map((text) => issuesIn(text, learned))),
    guesses: vi.fn(async () => ["Fehler", "Fehlt"]),
    learn: vi.fn(async (word: string) => void learned.add(word)),
    showMenu: vi.fn(async (entries: PopUpEntry[]) => void menus.push(entries)),
  } satisfies SpellingPort;
  const mounted = mountEditor(port);
  mounted.editor.setMarkdownGraphic(false);
  mounted.editor.setPath(path);
  mounted.editor.setDocument(document, 1, true);
  mounted.editor.setSpelling(true);
  const marked = (kind = "spelling") =>
    Array.from(mounted.parent.querySelectorAll(`.is-${kind}`), (node) => node.textContent);
  const choose = (text: string) => {
    const entry = menus.at(-1)?.find((candidate) => candidate.kind === "action" && candidate.text === text);
    if (entry?.kind !== "action") throw new Error(`No entry ${text}`);
    entry.run?.();
  };
  return { ...mounted, port, menus, marked, choose };
}

/** Lets the pending check and its answer pass. */
export async function settle(ms = 0): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
}

export function type(view: EditorView, insert: string): void {
  const { head } = view.state.selection.main;
  view.dispatch({
    changes: { from: head, insert },
    selection: { anchor: head + insert.length },
    userEvent: "input.type",
  });
}
