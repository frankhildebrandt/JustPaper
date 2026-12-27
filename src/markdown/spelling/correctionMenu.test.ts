// @vitest-environment happy-dom
import { undo } from "@codemirror/commands";
import { runScopeHandlers, type EditorView } from "@codemirror/view";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { SpellingIssue } from "../../spelling/spellingPort";
import { issue, lateAnswer, mountSpelling, PAUSE_MS, settle, type } from "./spelling.testkit";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Asks for the menu at the caret, whose place on screen the test DOM does not know. */
function pressAltEnter(view: EditorView): boolean {
  vi.spyOn(view, "coordsAtPos").mockReturnValue({ left: 5, right: 5, top: 10, bottom: 20 });
  return runScopeHandlers(view, new KeyboardEvent("keydown", { key: "Enter", altKey: true }), "editor");
}

it("corrects the word at the caret as one step to undo", async () => {
  const { editor, menus, choose, port, view } = mountSpelling("Ein ");
  view.dispatch({ selection: { anchor: 4 } });
  type(view, "Fexxler");
  expect(pressAltEnter(view)).toBe(true);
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

it.each([
  ["another word", 0, 3, { from: 0, to: 3 }],
  ["the word itself", 4, 11, { from: 10, to: 10 }],
])("corrects in a draft with %s selected, without counting it as written", async (_, from, to, expected) => {
  const { editor, view, choose } = mountSpelling("Ein Fexxler hier");
  const typed = vi.fn();
  editor.onWordsTyped(typed);
  editor.setDrafting(true);
  await settle();
  vi.spyOn(view, "coordsAtPos").mockReturnValue({ left: 5, right: 5, top: 10, bottom: 20 });
  vi.spyOn(view, "posAtCoords").mockReturnValue(6);
  editor.select(from, to);
  view.contentDOM.querySelector(".is-spelling")!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  await settle();
  choose("Fehler");
  expect(editor.getDocument()).toBe("Ein Fehler hier");
  expect(editor.getSelection()).toEqual(expected);
  expect(typed).not.toHaveBeenCalled();
});

it("ignores and learns words only when asked to", async () => {
  const { editor, port, marked, choose, view } = mountSpelling("axxa bxxb\n\naxxa bxxb");
  await settle();
  pressAltEnter(view);
  await settle();
  choose("Ignorieren");
  expect(marked()).toEqual(["bxxb", "bxxb"]);
  expect(port.learn).not.toHaveBeenCalled();
  editor.setCaretOffset(6);
  pressAltEnter(view);
  await settle();
  choose("Lernen");
  await settle();
  expect(port.learn.mock.calls).toEqual([["bxxb"]]);
  expect(marked()).toEqual([]);
});

type Mounted = ReturnType<typeof mountSpelling>;

const changes: [string, (mounted: Mounted) => void][] = [
  [
    "a document with the same first line opens",
    ({ editor }) => editor.setDocument("Fexxler hier\nNeu", 1, true),
  ],
  ["the paragraph changes", ({ view }) => view.dispatch({ changes: { from: 0, insert: "Und " } })],
  ["reading begins", ({ editor }) => editor.setReading(true)],
  ["the check is switched off", ({ editor }) => editor.setSpelling(false)],
];

it.each(changes)("shows no menu when %s while the system still guesses", async (_, change) => {
  const mounted = mountSpelling("Fexxler hier\nAlt");
  const guesses = lateAnswer<string[]>();
  mounted.port.guesses.mockReturnValueOnce(guesses.promise);
  await settle();
  pressAltEnter(mounted.view);
  await settle();
  expect(mounted.port.guesses).toHaveBeenCalled();
  change(mounted);
  guesses.give(["Fehler"]);
  await settle();
  expect(mounted.port.showMenu).not.toHaveBeenCalled();
});

it.each(changes)("lets an open menu do nothing after %s", async (_, change) => {
  const mounted = mountSpelling("Fexxler hier\nAlt");
  const { choose, editor, port, view, marked } = mounted;
  await settle();
  pressAltEnter(view);
  await settle();
  change(mounted);
  const before = editor.getDocument();
  ["Fehler", "Lernen", "Ignorieren"].forEach(choose);
  expect(editor.getDocument()).toBe(before);
  expect(port.learn).not.toHaveBeenCalled();
  editor.setReading(false);
  editor.setSpelling(true);
  editor.setDocument("Fexxler hier", 1, true);
  await settle();
  expect(marked()).toEqual(["Fexxler"]);
});

it("waits for a check that is already on its way before it opens", async () => {
  const { port, view } = mountSpelling("");
  await settle();
  const answer = lateAnswer<SpellingIssue[][]>();
  port.check.mockReturnValueOnce(answer.promise);
  type(view, "Fexxler");
  await settle(PAUSE_MS);
  pressAltEnter(view);
  await settle();
  expect(port.showMenu).not.toHaveBeenCalled();
  answer.give([[issue("spelling", 0, "Fexxler")]]);
  await settle();
  expect(port.showMenu).toHaveBeenCalledOnce();
  expect(port.check).toHaveBeenCalledOnce();
});

it("still ignores a word after switching the check off and passing through source code", async () => {
  const { choose, editor, marked, view } = mountSpelling("Fexxler hier");
  await settle();
  pressAltEnter(view);
  await settle();
  choose("Ignorieren");
  editor.setSpelling(false);
  editor.setSpelling(true);
  await settle();
  expect(marked()).toEqual([]);
  editor.setPath("main.lua");
  editor.setPath("rede.md");
  editor.setDocument("Fexxler und Texxt", 1, true);
  await settle();
  expect(marked()).toEqual(["Texxt"]);
});
