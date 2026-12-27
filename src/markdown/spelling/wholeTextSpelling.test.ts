// @vitest-environment happy-dom
import { undo } from "@codemirror/commands";
import { runScopeHandlers, type EditorView } from "@codemirror/view";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { MenuEntry } from "../../menu/spec";
import type { SpellingIssue, SpellingPort } from "../../spelling/spellingPort";
import { mountEditor } from "../editor.testkit";

const PAUSE_MS = 400;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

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

function issue(kind: SpellingIssue["kind"], from: number, word: string): SpellingIssue {
  return { kind, from, to: from + word.length, message: null, corrections: [] };
}

function mountSpelling(document: string, path = "rede.md") {
  const learned = new Set<string>();
  const menus: MenuEntry[][] = [];
  const port = {
    check: vi.fn(async (texts: string[]) => texts.map((text) => issuesIn(text, learned))),
    guesses: vi.fn(async () => ["Fehler", "Fehlt"]),
    learn: vi.fn(async (word: string) => void learned.add(word)),
    showMenu: vi.fn(async (entries: MenuEntry[]) => void menus.push(entries)),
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
async function settle(ms = 0): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
}

function type(view: EditorView, insert: string): void {
  const { head } = view.state.selection.main;
  view.dispatch({
    changes: { from: head, insert },
    selection: { anchor: head + insert.length },
    userEvent: "input.type",
  });
}

const altEnter = () => new KeyboardEvent("keydown", { key: "Enter", altKey: true });

it("marks an opened text at once and checks each paragraph only once", async () => {
  const { editor, port, marked, view } = mountSpelling("Ein Fexxler.\n\nThis are a Texxt.");
  await settle();
  expect(marked()).toEqual(["Fexxler", "Texxt"]);
  expect(marked("grammar")).toEqual(["are"]);
  editor.setCaretOffset(0);
  type(view, "Nun: ");
  await settle(PAUSE_MS);
  expect(port.check.mock.calls).toEqual([
    [["Ein Fexxler.", "This are a Texxt."]],
    [["Nun: Ein Fexxler."]],
  ]);
  expect(marked()).toEqual(["Fexxler", "Texxt"]);
});

it("leaves the word being typed alone until the writer moves on", async () => {
  const { marked, view } = mountSpelling("Alt: axxt. ");
  await settle();
  view.dispatch({ selection: { anchor: 11 } });
  type(view, "Nexxu");
  await settle(PAUSE_MS);
  expect(marked()).toEqual(["axxt"]);
  type(view, " ");
  await settle(PAUSE_MS);
  expect(marked()).toEqual(["axxt", "Nexxu"]);
});

it("never puts a late answer on a newer text", async () => {
  const { port, marked, view, editor } = mountSpelling("");
  let answer: (issues: SpellingIssue[][]) => void = () => undefined;
  port.check.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  editor.setDocument("Fexxler hier", 1, true);
  await settle();
  view.dispatch({ changes: { from: 0, to: 7, insert: "Gut" } });
  answer([[issue("spelling", 0, "Fexxler")]]);
  await settle();
  expect(marked()).toEqual([]);
});

it.each([
  [
    "rede.md",
    "---\ntitle: axxa\n---\n\n> [!bxxb] Titel\n\n`cxxc` <b class=\"dxxd\">Texxt</b> &exxe; <https://fxxf.de>\n" +
      "[Lixxnk](https://gxxg.de) [[hxxh|Alixxas]] [[ixxi]] ![Bixxld](jxxj.png)\n\n```\nkxxk\n```\n",
    ["Texxt", "Lixxnk", "Alixxas", "Bixxld"],
  ],
  [
    "rede.typ",
    "#set text(font: \"axxa\")\n= Titexxl\n`bxxb` $cxxc$ @dxxd <exxe> https://fxxf.de // gxxg\n" +
      "#text(fill: hxxh)[Texxt *fexxtt*] danaxxch\n```\nixxi\n```\n",
    ["Titexxl", "Texxt", "fexxtt", "danaxxch"],
  ],
  ["liste.txt", "`axxa`", ["axxa"]],
  ["main.lua", "-- axxa", []],
])("marks only the prose of %s", async (path, document, expected) => {
  const { marked, editor } = mountSpelling(document, path);
  await settle();
  expect(marked()).toEqual(expected);
  editor.setFormatted(false);
  await settle();
  expect(marked()).toEqual(expected);
});

it("corrects the word at the caret as one step to undo", async () => {
  const { editor, menus, choose, port, view } = mountSpelling("Ein ");
  view.dispatch({ selection: { anchor: 4 } });
  type(view, "Fexxler");
  expect(runScopeHandlers(view, altEnter(), "editor")).toBe(true);
  vi.spyOn(view, "coordsAtPos").mockReturnValue({ left: 5, right: 5, top: 10, bottom: 20 });
  await settle();
  expect(port.guesses).toHaveBeenCalledWith("Ein Fexxler", 4, 11);
  expect(menus[0].map((entry) => (entry.kind === "action" ? entry.text : entry.kind))).toEqual([
    "Fehler",
    "Fehlt",
    "separator",
    "Lernen",
    "Ignorieren",
  ]);
  choose("Fehler");
  expect(editor.getDocument()).toBe("Ein Fehler");
  expect(editor.getCaretOffset()).toBe(10);
  undo(view);
  expect(editor.getDocument()).toBe("Ein Fexxler");
});

it("opens its menu on a marked word and leaves the normal one elsewhere", async () => {
  const { parent, port, view, choose, editor } = mountSpelling("This are a Texxt");
  await settle();
  const rightClick = (target: Element, pos: number) => {
    vi.spyOn(view, "posAtCoords").mockReturnValue(pos);
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 7, clientY: 9 });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  };
  expect(rightClick(parent.querySelector(".cm-line")!, 5)).toBe(false);
  expect(port.showMenu).not.toHaveBeenCalled();
  expect(rightClick(parent.querySelector(".is-grammar")!, 6)).toBe(true);
  await settle();
  expect(port.showMenu.mock.calls[0]).toEqual([expect.anything(), { x: 7, y: 9 }]);
  expect(port.guesses).not.toHaveBeenCalled();
  choose("is");
  expect(editor.getDocument()).toBe("This is a Texxt");
});

it("ignores and learns words only when asked to", async () => {
  const { editor, port, marked, choose, view } = mountSpelling("axxa bxxb\n\naxxa bxxb");
  vi.spyOn(view, "coordsAtPos").mockReturnValue({ left: 5, right: 5, top: 10, bottom: 20 });
  await settle();
  runScopeHandlers(view, altEnter(), "editor");
  await settle();
  choose("Ignorieren");
  expect(marked()).toEqual(["bxxb", "bxxb"]);
  expect(port.learn).not.toHaveBeenCalled();
  editor.setCaretOffset(6);
  runScopeHandlers(view, altEnter(), "editor");
  await settle();
  choose("Lernen");
  await settle();
  expect(port.learn.mock.calls).toEqual([["bxxb"]]);
  expect(marked()).toEqual([]);
});

it("marks nothing while reading or when switched off", async () => {
  const { editor, marked, view } = mountSpelling("Fexxler");
  await settle();
  editor.setReading(true);
  expect(marked()).toEqual([]);
  editor.setReading(false);
  expect(marked()).toEqual(["Fexxler"]);
  editor.setSpelling(false);
  expect(marked()).toEqual([]);
  expect(view.contentDOM.classList.contains("marks-own-spelling")).toBe(false);
});
