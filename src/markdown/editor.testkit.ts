import { EditorView } from "@codemirror/view";
import { onTestFinished, vi } from "vitest";
import type { SpellingPort } from "../spelling/spellingPort";
import { bindPaperEditor } from "./editor";

export function mountEditor(spelling?: SpellingPort) {
  const parent = document.createElement("div");
  const editor = bindPaperEditor(parent, spelling);
  onTestFinished(editor.destroy);
  editor.setMarkdownGraphic(true);
  const view = EditorView.findFromDOM(parent.querySelector(".cm-content")!)!;
  return { editor, view, parent };
}

/**
 * Puts the character at `pos` under every click. CodeMirror's own guess is off,
 * as it can be in WebKit where a line wraps.
 */
export function placeUnderPointer(view: EditorView, pos: number): void {
  const { node, offset } = view.domAtPos(pos);
  const range = document.createRange();
  range.setStart(node, offset);
  Object.assign(document, { caretRangeFromPoint: () => range });
  onTestFinished(() => void Reflect.deleteProperty(document, "caretRangeFromPoint"));
  vi.spyOn(view, "coordsAtPos").mockReturnValue({ left: 5, right: 5, top: 10, bottom: 20 });
  vi.spyOn(view, "posAtCoords").mockReturnValue(0);
}
