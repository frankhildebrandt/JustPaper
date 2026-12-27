import { highlightSelectionMatches, search, searchKeymap } from "@codemirror/search";
import { EditorState, type Extension } from "@codemirror/state";
import { keymap } from "@codemirror/view";

const GERMAN_PHRASES = {
  Find: "Suchen",
  Replace: "Ersetzen durch",
  next: "Weiter",
  previous: "Zurück",
  all: "Alle markieren",
  "match case": "Aa",
  regexp: ".*",
  "by word": "Wort",
  replace: "Ersetzen",
  "replace all": "Alle ersetzen",
  close: "Schließen",
  "Go to line": "Gehe zu Zeile",
  go: "Los",
  "current match": "Aktueller Treffer",
  "on line": "in Zeile",
  "replaced match on line $": "Treffer in Zeile $ ersetzt",
  "replaced $ matches": "$ Treffer ersetzt",
};

/**
 * Find and replace in a panel below the text, with multiple carets for
 * "select all matches" and Mod-D.
 */
export function searchExtensions(): Extension {
  return [
    search(),
    highlightSelectionMatches({ minSelectionLength: 2 }),
    keymap.of(searchKeymap),
    EditorState.allowMultipleSelections.of(true),
    EditorState.phrases.of(GERMAN_PHRASES),
  ];
}
