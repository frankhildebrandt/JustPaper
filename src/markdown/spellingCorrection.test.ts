// @vitest-environment happy-dom
import type { EditorView } from "@codemirror/view";
import { expect, it, vi } from "vitest";
import { mountEditor } from "./editor.testkit";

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
