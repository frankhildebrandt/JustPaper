import type { EditorState, Range } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  ViewPlugin,
  type DecorationSet,
  type ViewUpdate,
} from "@codemirror/view";
import type { SourceRange } from "../highlightRange";
import { guessLanguage } from "../writing/language";
import { countSyllables } from "../writing/syllables";
import { styleMarks, type StyleChecks } from "../writing/styleMarks";
import { backendFor } from "./backendFor";
import { kindField, writingAidsField } from "./editorFields";
import { docSource } from "./parsedDoc";

/** Text above the viewport that is read too, so repetitions stay marked while scrolling. */
const LOOKBACK_CHARS = 400;

const MARKS: Record<keyof StyleChecks, Decoration> = {
  fillerWords: Decoration.mark({ class: "style-filler" }),
  repeatedWords: Decoration.mark({ class: "style-repeated" }),
  longSentences: Decoration.mark({ class: "style-long" }),
};

/**
 * Marks style issues and counts syllables in the visible prose. Source code,
 * code blocks, tables, and frontmatter stay untouched.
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
  const source = docSource(state.doc);
  const lines = proseLines(state, Math.max(0, viewport.from - LOOKBACK_CHARS), viewport.to);
  const language = guessLanguage(source.slice(viewport.from, viewport.to));
  const marks = styleMarks(source, lines, aids, language).map(({ check, from, to }) =>
    MARKS[check].range(from, to),
  );
  const counts = aids.syllables
    ? verses(state, lines).map(({ from, to }) =>
        syllableCount(from, countSyllables(source.slice(from, to), language)),
      )
    : [];
  return Decoration.set([...counts, ...marks], true);
}

function syllableCount(lineFrom: number, count: number): Range<Decoration> {
  return Decoration.line({
    class: "syllable-line",
    attributes: { "data-syllables": String(count) },
  }).range(lineFrom);
}

/** The non-empty lines between `from` and `to` outside code, tables, and frontmatter. */
function proseLines(state: EditorState, from: number, to: number): SourceRange[] {
  const skipped = backendFor(state).nonProse(state);
  const lines: SourceRange[] = [];
  for (let pos = from; pos <= to; ) {
    const line = state.doc.lineAt(pos);
    const inside = skipped.some((block) => line.from < block.to && line.to >= block.from);
    if (!inside && line.text.trim() !== "") {
      lines.push({ from: line.from, to: line.to });
    }
    pos = line.to + 1;
  }
  return lines;
}

/** Lines that are sung: everything but headings. */
function verses(state: EditorState, lines: readonly SourceRange[]): SourceRange[] {
  const headings = new Set(backendFor(state).headings(state).map((heading) => heading.from));
  return lines.filter((line) => !headings.has(line.from));
}
