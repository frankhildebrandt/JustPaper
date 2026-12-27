// @vitest-environment happy-dom
import { undo } from "@codemirror/commands";
import type { EditorView } from "@codemirror/view";
import { expect, it, vi } from "vitest";
import { mountEditor } from "../editor.testkit";

/** Sends the event of the spelling menu that replaces `[from, to]`. */
function correct(view: EditorView, from: number, to: number, data: string): InputEvent {
  const [start, end] = [view.domAtPos(from), view.domAtPos(to)];
  const event = new InputEvent("beforeinput", {
    bubbles: true,
    cancelable: true,
    inputType: "insertReplacementText",
    data,
  });
  event.getTargetRanges = () => [
    { startContainer: start.node, startOffset: start.offset, endContainer: end.node, endOffset: end.offset, collapsed: false },
  ];
  view.contentDOM.dispatchEvent(event);
  return event;
}

it.each([true, false])("corrects the misspelled word, not the selection (draft: %s)", (drafting) => {
  const { editor, view } = mountEditor();
  const typed = vi.fn();
  editor.onWordsTyped(typed);
  editor.setDocument("viel zuhause", 1, true);
  editor.setDrafting(drafting);
  editor.select(0, 4);
  expect(correct(view, 5, 12, "zu Hause").defaultPrevented).toBe(true);
  expect(editor.getDocument()).toBe("viel zu Hause");
  expect(editor.getSelection()).toEqual({ from: 0, to: 4 });
  expect(typed).not.toHaveBeenCalled();
});

it.each([
  ["the word itself", 5, 10],
  ["a part of the word", 6, 8],
  ["a caret in the word", 7, 7],
])("puts the caret behind the correction of %s", (_, from, to) => {
  const { editor, view } = mountEditor();
  editor.setDocument("viel falsh", 1, true);
  editor.select(from, to);
  correct(view, 5, 10, "falsch");
  expect(editor.getSelection()).toEqual({ from: 11, to: 11 });
});

it("is a step of its own to undo", () => {
  const { editor, view } = mountEditor();
  editor.setDocument("", 1, true);
  view.dispatch({ changes: { from: 0, insert: "falsh" }, userEvent: "input.type" });
  correct(view, 0, 5, "falsch");
  view.dispatch({ changes: { from: 6, insert: "!" }, userEvent: "input.type" });
  undo(view);
  expect(editor.getDocument()).toBe("falsch");
  undo(view);
  expect(editor.getDocument()).toBe("falsh");
});

it("keeps the caret behind an automatic correction", () => {
  const { editor, view } = mountEditor();
  editor.setDocument("falsh", 1, true);
  editor.setCaretOffset(5);
  correct(view, 0, 5, "falsch");
  expect(editor.getDocument()).toBe("falsch");
  expect(editor.getCaretOffset()).toBe(6);
});

it("changes nothing in reading mode", () => {
  const { editor, view } = mountEditor();
  editor.setDocument("falsh", 1, true);
  editor.setReading(true);
  correct(view, 0, 5, "falsch");
  expect(editor.getDocument()).toBe("falsh");
});
