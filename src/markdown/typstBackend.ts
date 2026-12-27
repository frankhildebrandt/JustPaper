import type { EditorState } from "@codemirror/state";
import { sectionHeadings, touches, type SourceRange } from "../highlightRange";
import { typstDecorationSpecs } from "../typst/decorationSpecs";
import { typstMarkup } from "../typst/markup";
import { headingPrefixRanges } from "./blockDecorations";
import type { Block as TypstBlock } from "../typst/parse";
import { linkAt } from "./linkAt";
import { addHeadingMark, removeHeadingMark } from "./headingEdit";
import type { DecorationKind } from "./decorationSpecs";
import {
  assetBaseField,
  showMarksField,
} from "./editorFields";
import type { LanguageBackend, SyntaxPass } from "./languageBackend";
import { docSource, typstBlocks } from "./parsedDoc";
import { atomicRangesOf, type RevealTrace } from "./syntaxReveal";

const ATOMIC_KINDS = new Set<DecorationKind>([
  "hide",
  "linebreak-widget",
  "glyph-widget",
  "image-widget",
  "hr-widget",
  "table-widget",
]);

/** The cached Typst blocks of `state`. */
function blocksOf(state: EditorState): TypstBlock[] {
  return typstBlocks(state.doc);
}

/** The blocks around `range`, or all without one. */
function blocksAt(state: EditorState, range?: SourceRange): TypstBlock[] {
  return range ? blocksOf(state).filter((block) => touches(block, range)) : blocksOf(state);
}

/**
 * Decoration specs and atomic ranges of the whole Typst document.
 */
function decorate(
  state: EditorState,
  caret: number,
  trace: RevealTrace,
): SyntaxPass {
  const blocks = blocksOf(state);
  const specs = typstDecorationSpecs(blocks, {
    showMarks: state.field(showMarksField),
    caret,
    source: docSource(state.doc),
    projectRoot: state.field(assetBaseField).projectRoot ?? undefined,
    trace,
  });
  const fixed = headingPrefixRanges(blocks);
  return { specs, atomic: atomicRangesOf(specs, ATOMIC_KINDS, fixed) };
}

/**
 * Typst on top of the cached Typst parse, decorated as one region that is
 * rebuilt as a whole. It has no graphic blocks or todos.
 */
export const typstBackend: LanguageBackend = {
  regions: (state) => [
    {
      from: 0,
      to: state.doc.length,
      fresh: true,
      decorate: (caret, trace) => decorate(state, caret, trace),
    },
  ],

  linkAt: (state, offset) => linkAt(blocksOf(state), offset),

  headings: (state, range) => sectionHeadings(blocksAt(state, range)),

  nonProse: (state, range) => blocksAt(state, range).filter((block) => block.kind === "codeblock"),

  inlineMarkup: (state, range) => typstMarkup(state.doc, blocksAt(state, range)),

  graphicBlocks: () => [],

  headingKey: "=",

  addHeading(state, pos) {
    return addHeadingMark(docSource(state.doc), blocksOf(state), pos, "=");
  },

  removeHeading(state, pos) {
    return removeHeadingMark(blocksOf(state), pos, "=");
  },

  toggleTodo: () => undefined,
};
