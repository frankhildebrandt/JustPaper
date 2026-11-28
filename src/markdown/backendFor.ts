import type { EditorState } from "@codemirror/state";
import { languageField } from "./editorFields";
import type { LanguageBackend } from "./languageBackend";
import { markdownBackend } from "./markdownBackend";
import { typstBackend } from "./typstBackend";

/**
 * The language backend for the document in `state`.
 */
export function backendFor(state: EditorState): LanguageBackend {
  return state.field(languageField) === "typst" ? typstBackend : markdownBackend;
}
