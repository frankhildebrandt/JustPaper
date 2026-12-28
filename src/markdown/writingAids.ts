import type { EditorState, Range } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  ViewPlugin,
  type DecorationSet,
  type ViewUpdate,
} from "@codemirror/view";
import type { SourceRange } from "../highlightRange";
import { guessLanguage, type Language } from "../writing/language";
import { countSyllables } from "../writing/syllables";
import { styleMarks, type StyleChecks } from "../writing/styleMarks";
import { backendFor } from "./backendFor";
import { kindField, writingAidsField } from "./editorFields";
import { proseLines } from "./proseLines";
import { proseText } from "./proseText";

/** Text above the viewport that is read too, so repetitions stay marked while scrolling. */
const LOOKBACK_CHARS = 400;

const MARKS: Record<keyof StyleChecks, Decoration> = {
  fillerWords: Decoration.mark({ class: "style-filler" }),
  repeatedWords: Decoration.mark({ class: "style-repeated" }),
  longSentences: Decoration.mark({ class: "style-long" }),
};

/**
 * Marks style issues and counts syllables in the visible prose. Source code,
 * code blocks, tables, frontmatter, and markup within a line stay untouched.
 */
export const writingAids = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = aidDecorations(view);
    }

    update(update: ViewUpdate): void {
      const { state, startState } = update;
      if (
        update.docChanged ||
        update.viewportChanged ||
        state.field(writingAidsField) !== startState.field(writingAidsField) ||
        state.field(kindField) !== startState.field(kindField)
      ) {
        this.decorations = aidDecorations(update.view);
      }
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

function aidDecorations({ state, viewport }: EditorView): DecorationSet {
  const aids = state.field(writingAidsField);
  if (state.field(kindField) === "code" || !Object.values(aids).some(Boolean)) {
    return Decoration.none;
  }
  const { from } = state.doc.lineAt(Math.max(0, viewport.from - LOOKBACK_CHARS));
  const range = { from, to: viewport.to };
  const source = proseText(state, range);
  const lines = proseLines(state, range.from, range.to);
  const language = guessLanguage(source.slice(viewport.from, viewport.to));
  const marks = styleMarks(source, lines, aids, language).map(({ check, from, to }) =>
    MARKS[check].range(from, to),
  );
  const counts = aids.syllables
    ? syllablesIn(state, source, lines, language).map(({ from, count }) => syllableCount(from, count))
    : [];
  return Decoration.set([...counts, ...marks], true);
}

function syllableCount(lineFrom: number, count: number): Range<Decoration> {
  return Decoration.line({
    class: "syllable-line",
    attributes: { "data-syllables": String(count) },
  }).range(lineFrom);
}

/** Counts the syllables of each of the `lines` that is sung; `source` has blanks in place of markup. */
export function syllablesIn(
  state: EditorState,
  source: string,
  lines: readonly SourceRange[],
  language: Language,
): { from: number; count: number }[] {
  return verses(state, lines).map(({ from, to }) => ({ from, count: countSyllables(source.slice(from, to), language) }));
}

/** Lines that are sung: everything but headings. */
export function verses(state: EditorState, lines: readonly SourceRange[]): SourceRange[] {
  if (lines.length === 0) {
    return [];
  }
  const range = { from: lines[0].from, to: lines[lines.length - 1].to };
  const headings = new Set(backendFor(state).headings(state, range).map((heading) => heading.from));
  return lines.filter((line) => !headings.has(line.from));
}
