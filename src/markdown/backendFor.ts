import type { EditorState } from "@codemirror/state";
import type { DocumentKind } from "../documentKind";
import { formattedField, kindField } from "./editorFields";
import type { LanguageBackend } from "./languageBackend";
import { markdownBackend } from "./markdownBackend";
import { plainBackend } from "./plainBackend";
import { typstBackend } from "./typstBackend";

type BackendPair = { formatted: LanguageBackend; source: LanguageBackend };

/**
 * Keeps a language's links, headings and tasks but shows its raw source.
 */
function sourceOnly(backend: LanguageBackend): LanguageBackend {
  return {
    ...backend,
    regions: () => [],
    graphicBlocks: () => [],
    addHeading: () => undefined,
    removeHeading: () => undefined,
  };
}

const PLAIN: BackendPair = { formatted: plainBackend, source: plainBackend };

const BACKENDS: Record<DocumentKind, BackendPair> = {
  markdown: { formatted: markdownBackend, source: sourceOnly(markdownBackend) },
  typst: { formatted: typstBackend, source: sourceOnly(typstBackend) },
  text: PLAIN,
  code: PLAIN,
};

/**
 * The language backend for the document in `state`.
 */
export function backendFor(state: EditorState): LanguageBackend {
  const pair = BACKENDS[state.field(kindField)];
  return state.field(formattedField) ? pair.formatted : pair.source;
}
