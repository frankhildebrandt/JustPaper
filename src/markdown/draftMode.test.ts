// @vitest-environment happy-dom
import { redo, undo } from "@codemirror/commands";
import { openSearchPanel, replaceAll, SearchQuery, setSearchQuery } from "@codemirror/search";
import { EditorSelection } from "@codemirror/state";
import { runScopeHandlers, type EditorView } from "@codemirror/view";
import { expect, it } from "vitest";
import { mountEditor } from "./editor.testkit";

function mountDraft(text: string, path = "note.md") {
  const mounted = mountEditor();
  mounted.editor.setPath(path);
  mounted.editor.setDocument(text, 1, true);
  mounted.editor.setDrafting(true);
  return mounted;
}

function press(view: EditorView, key: string, modifiers: KeyboardEventInit = {}): boolean {
  return runScopeHandlers(view, new KeyboardEvent("keydown", { key, ...modifiers }), "editor");
}

function type(view: EditorView, text: string, userEvent = "input.type"): void {
  view.dispatch(view.state.replaceSelection(text), { userEvent });
}

it.each([
  ["Backspace", {}],
  ["Backspace", { ctrlKey: true }],
  ["Backspace", { altKey: true }],
  ["Backspace", { metaKey: true }],
  ["Delete", {}],
  ["Delete", { ctrlKey: true }],
  ["k", { ctrlKey: true, shiftKey: true }],
  ["K", { ctrlKey: true, shiftKey: true }],
] as const)("keeps the text when %s is pressed with %o, with and without a selection", (key, modifiers) => {
  const { editor, view } = mountDraft("one two three");
  editor.setCaretOffset(7);
  press(view, key, modifiers);
  editor.select(4, 7);
  press(view, key, modifiers);
  expect(editor.getDocument()).toBe("one two three");
});

it.each(["delete.cut", "delete.line", "delete.selection", "move.drop", "move.line", "move.character", "input.type"])(
  "ignores a %s that takes text away",
  (userEvent) => {
    const { editor, view } = mountDraft("one two");
    view.dispatch({ changes: { from: 0, to: 4 }, userEvent });
    expect(editor.getDocument()).toBe("one two");
  },
);

it("keeps a heading mark when Backspace is pressed behind it", () => {
  const { editor, view } = mountDraft("## Title");
  editor.setCaretOffset(3);
  press(view, "Backspace");
  expect(editor.getDocument()).toBe("## Title");
});

it("neither undoes nor redoes what would remove text, and catches up afterwards", () => {
  const { editor, view } = mountDraft("one");
  editor.setCaretOffset(3);
  type(view, " two");
  undo(view);
  expect(editor.getDocument()).toBe("one two");
  editor.setDrafting(false);
  undo(view);
  expect(editor.getDocument()).toBe("one");
  editor.setDrafting(true);
  redo(view);
  expect(editor.getDocument()).toBe("one two");
});

it("undoes a deletion from before the draft, because that brings text back", () => {
  const { editor, view } = mountDraft("one two");
  editor.setDrafting(false);
  view.dispatch({ changes: { from: 3, to: 7 }, userEvent: "delete.selection" });
  editor.setDrafting(true);
  undo(view);
  expect(editor.getDocument()).toBe("one two");
  redo(view);
  expect(editor.getDocument()).toBe("one two");
});

it.each(["input.type", "input.type.compose.start", "input.paste"])(
  "writes behind the selection on %s",
  (userEvent) => {
    const { editor, view } = mountDraft("one two three");
    editor.select(4, 7);
    type(view, "X", userEvent);
    expect(editor.getDocument()).toBe("one twoX three");
    expect(editor.getSelection()).toEqual({ from: 8, to: 8 });
  },
);

it("writes behind every selection when there are several carets", () => {
  const { editor, view } = mountDraft("one two");
  view.dispatch({ selection: EditorSelection.create([EditorSelection.range(0, 3), EditorSelection.range(4, 7)]) });
  type(view, "!");
  expect(editor.getDocument()).toBe("one! two!");
  expect(view.state.selection.ranges.map(({ head }) => head)).toEqual([4, 9]);
});

it("breaks the line behind the selection", () => {
  const { editor, view } = mountDraft("one two three");
  editor.select(4, 7);
  press(view, "Enter");
  expect(editor.getDocument().replace(" \n", "\n")).toBe("one two\nthree");
});

it("lets input methods replace their provisional text", () => {
  const { editor, view } = mountDraft("caf");
  const compose = (from: number, to: number, insert: string, userEvent: string) =>
    view.dispatch({
      changes: { from, to, insert },
      selection: { anchor: from, head: from + insert.length },
      userEvent,
    });
  editor.setCaretOffset(3);
  compose(3, 3, "´", "input.type.compose.start");
  compose(3, 4, "é", "input.type.compose");
  expect(editor.getDocument()).toBe("café");
  compose(3, 4, "", "input.type.compose");
  expect(editor.getDocument()).toBe("caf");
});

it("lets a held key swap its letter for an accent", () => {
  const { editor, view } = mountDraft("cafe");
  editor.setCaretOffset(4);
  view.dispatch({ changes: { from: 3, to: 4, insert: "é" }, userEvent: "input.type" });
  expect(editor.getDocument()).toBe("café");
});

it("starts a composition behind the selection", () => {
  const { editor, view } = mountDraft("one two");
  editor.select(0, 3);
  view.contentDOM.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
  expect(editor.getSelection()).toEqual({ from: 3, to: 3 });
  expect(editor.getDocument()).toBe("one two");
});

it("takes a correction from the spelling menu instead of writing it behind the word", () => {
  const { editor, view } = mountDraft("falsh geschrieben");
  editor.select(0, 5);
  view.contentDOM.dispatchEvent(
    new InputEvent("beforeinput", { bubbles: true, cancelable: true, inputType: "insertReplacementText", data: "falsch" }),
  );
  expect(editor.getDocument()).toBe("falsch geschrieben");
});

it("continues and ends lists, and still outdents", () => {
  const { editor, view } = mountDraft("- one");
  editor.setCaretOffset(5);
  press(view, "Enter");
  expect(editor.getDocument()).toBe("- one\n- ");
  press(view, "Enter");
  expect(editor.getDocument()).toBe("- one\n");
  press(view, "Tab");
  const indented = editor.getDocument();
  press(view, "Tab", { shiftKey: true });
  expect(editor.getDocument().length).toBeLessThan(indented.length);
});

it("does not replace found text", () => {
  const { editor, view } = mountDraft("one two one");
  openSearchPanel(view);
  view.dispatch({ effects: setSearchQuery.of(new SearchQuery({ search: "one", replace: "1" })) });
  replaceAll(view);
  expect(editor.getDocument()).toBe("one two one");
});

it("loads, reloads, completes links and takes suggestions as usual", () => {
  const { editor } = mountDraft("old text");
  editor.select(0, 8);
  editor.setDocument("changed on disk");
  expect(editor.getDocument()).toBe("changed on disk");
  editor.setDocument("", 1, true);
  expect(editor.getDocument()).toBe("");
  editor.setDocument("see [[no", 1, true);
  editor.replaceRange(4, 8, "[[note]]");
  expect(editor.getDocument()).toBe("see [[note]]");
  editor.select(0, 3);
  editor.change([{ from: 0, to: 3, insert: "read" }]);
  expect(editor.getDocument()).toBe("read [[note]]");
});

it("leaves source files alone and is off in a new window", () => {
  const { editor, view } = mountDraft("local gap = 8", "config.lua");
  editor.setCaretOffset(13);
  press(view, "Backspace");
  expect(editor.getDocument()).toBe("local gap = ");
  editor.setPath("note.md");
  press(view, "Backspace");
  expect(editor.getDocument()).toBe("local gap = ");
  expect(mountEditor().editor.isDrafting()).toBe(false);
});
