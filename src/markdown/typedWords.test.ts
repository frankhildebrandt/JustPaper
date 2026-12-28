// @vitest-environment happy-dom
import { deleteLineBoundaryBackward, deleteToLineEnd, redo, undo } from "@codemirror/commands";
import { EditorSelection } from "@codemirror/state";
import { runScopeHandlers, type EditorView } from "@codemirror/view";
import { expect, it } from "vitest";
import { mountEditor } from "./editor.testkit";

/** Mounts an editor and sums up the words it reports as written by hand. */
function mountCounter(text = "", path = "note.md") {
  const { editor, view } = mountEditor();
  let words = 0;
  editor.onWordsTyped((delta) => {
    words += delta;
  });
  editor.setPath(path);
  editor.setDocument(text, 1, true);
  editor.setCaretOffset(text.length);
  return { editor, view, words: () => words };
}

function type(view: EditorView, text: string): void {
  for (const letter of text) {
    view.dispatch(view.state.replaceSelection(letter), { userEvent: "input.type" });
  }
}

function insert(view: EditorView, text: string, userEvent: string): void {
  view.dispatch(view.state.replaceSelection(text), { userEvent });
}

function press(view: EditorView, key: string, modifiers: KeyboardEventInit = {}): void {
  runScopeHandlers(view, new KeyboardEvent("keydown", { key, ...modifiers }), "editor");
}

it("counts typed words and takes them back when backspacing", () => {
  const { editor, view, words } = mountCounter("Before.\n");
  type(view, "one two three");
  expect(words()).toBe(3);
  for (let i = 0; i < 6; i++) press(view, "Backspace");
  expect(editor.getDocument()).toBe("Before.\none two");
  expect(words()).toBe(2);
  type(view, " three");
  expect(words()).toBe(3);
});

it("takes back a word deleted by the word key or forwards", () => {
  const { editor, view, words } = mountCounter();
  type(view, "one two three");
  press(view, "Backspace", { ctrlKey: true });
  press(view, "Backspace", { altKey: true });
  const left = editor.getDocument().trim().split(" ").length;
  expect(left).toBeLessThan(3);
  expect(words()).toBe(left);
  type(view, " a");
  editor.setCaretOffset(editor.getDocument().length - 1);
  press(view, "Delete");
  expect(words()).toBe(left);
});

it.each([
  ["backwards", deleteLineBoundaryBackward, 13],
  ["forwards", deleteToLineEnd, 0],
] as const)("keeps the count when a key strikes out the line %s", (_, strikeOut, caret) => {
  const { editor, view, words } = mountCounter();
  type(view, "one two three");
  editor.setCaretOffset(caret);
  strikeOut(view);
  expect(editor.getDocument()).toBe("");
  expect(words()).toBe(3);
});

it("follows a word that is split and joined", () => {
  const { editor, view, words } = mountCounter();
  type(view, "sunflower");
  editor.setCaretOffset(3);
  press(view, "Enter");
  expect(words()).toBe(2);
  press(view, "Backspace");
  expect(words()).toBe(1);
});

it("does not count the number that Enter puts in front of the next list item", () => {
  const { editor, view, words } = mountCounter("1. ");
  type(view, "Eins");
  press(view, "Enter");
  expect(editor.getDocument()).toBe("1. Eins\n2. ");
  expect(words()).toBe(1);
  undo(view);
  expect(editor.getDocument()).toBe("1. Eins");
  redo(view);
  type(view, "Zwei");
  press(view, "Enter");
  press(view, "Enter");
  expect(editor.getDocument()).toBe("1. Eins\n2. Zwei\n");
  expect(words()).toBe(2);
});

it("never charges for typing over a selection", () => {
  const { editor, view, words } = mountCounter();
  type(view, "one two three");
  editor.select(0, 7);
  type(view, "x");
  expect(editor.getDocument()).toBe("x three");
  expect(words()).toBe(3);
});

it.each(["delete.selection", "delete.cut", "delete.line", "move.drop", "move.line"])(
  "keeps the count on %s",
  (userEvent) => {
    const { view, words } = mountCounter();
    type(view, "one two three");
    view.dispatch({ changes: { from: 0, to: 8 }, userEvent });
    expect(words()).toBe(3);
  },
);

it("keeps the count when a selection is deleted by key", () => {
  const { editor, view, words } = mountCounter();
  type(view, "one two three");
  editor.select(0, 7);
  press(view, "Backspace");
  expect(editor.getDocument()).toBe(" three");
  expect(words()).toBe(3);
});

it.each(["input.paste", "input.drop", "input.replace"])("does not count %s", (userEvent) => {
  const { view, words } = mountCounter();
  type(view, "my own ");
  insert(view, "a long foreign passage", userEvent);
  expect(words()).toBe(2);
});

it("leaves the count alone when text is pasted into a word and removed again", () => {
  const { editor, view, words } = mountCounter();
  type(view, "sunflower");
  editor.setCaretOffset(3);
  insert(view, "X Y", "input.paste");
  editor.select(3, 6);
  press(view, "Backspace");
  expect(editor.getDocument()).toBe("sunflower");
  expect(words()).toBe(1);
});

it("ignores suggestions, undo, redo, loading and switching files", () => {
  const { editor, view, words } = mountCounter();
  type(view, "one two");
  editor.change([{ from: 0, to: 7, insert: "a much better sentence" }]);
  editor.change([{ from: 22, insert: "[^1]" }]);
  while (undo(view));
  expect(editor.getDocument()).toBe("");
  while (redo(view));
  expect(editor.getDocument()).toBe("a much better sentence[^1]");
  editor.setDocument("changed on disk");
  editor.setDocument("another file", 1, true);
  editor.setDocument("", 1, true);
  expect(words()).toBe(2);
});

it("counts a word once while an input method rewrites it", () => {
  const { view, words } = mountCounter();
  const compose = (to: number, text: string, userEvent: string) =>
    view.dispatch({ changes: { from: 0, to, insert: text }, userEvent });
  compose(0, "ni", "input.type.compose.start");
  compose(2, "ni hao", "input.type.compose");
  compose(6, "你好", "input.type.compose");
  expect(words()).toBe(1);
  compose(2, "", "input.type.compose");
  expect(words()).toBe(0);
});

it("counts a word once when several carets change it", () => {
  const { view, words } = mountCounter("sunflower");
  view.dispatch({ selection: EditorSelection.create([EditorSelection.cursor(3), EditorSelection.cursor(6)]) });
  type(view, " ");
  expect(words()).toBe(2);
});

it("counts what a draft writes behind a selection", () => {
  const { editor, view, words } = mountCounter();
  type(view, "one two ");
  editor.setDrafting(true);
  editor.select(0, 8);
  type(view, "three");
  press(view, "Backspace");
  expect(editor.getDocument()).toBe("one two three");
  expect(words()).toBe(3);
});

it("does not count source files", () => {
  const { view, words } = mountCounter("", "config.lua");
  type(view, "local gap = 8");
  press(view, "Backspace");
  expect(words()).toBe(0);
});
