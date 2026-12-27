import { EditorView } from "@codemirror/view";
import { onTestFinished } from "vitest";
import { bindPaperEditor } from "./editor";

export function mountEditor() {
  const parent = document.createElement("div");
  const editor = bindPaperEditor(parent);
  onTestFinished(editor.destroy);
  editor.setMarkdownGraphic(true);
  const view = EditorView.findFromDOM(parent.querySelector(".cm-content")!)!;
  return { editor, view, parent };
}
