import { EditorView } from "@codemirror/view";
import { onTestFinished } from "vitest";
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
