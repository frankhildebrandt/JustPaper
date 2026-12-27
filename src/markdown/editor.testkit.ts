import { EditorView } from "@codemirror/view";
import { onTestFinished } from "vitest";
import { bindParserMode } from "../parserMode";

export function mountEditor() {
  const textarea = document.createElement("textarea");
  const parent = document.createElement("div");
  const editor = bindParserMode(textarea, parent, { setHost: () => {} });
  onTestFinished(editor.disconnect);
  editor.setParserMode("markdownEdit");
  editor.setMarkdownGraphic(true);
  const view = EditorView.findFromDOM(parent.querySelector(".cm-content")!)!;
  return { editor, view, parent };
}
