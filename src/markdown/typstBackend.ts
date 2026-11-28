import type { EditorState } from "@codemirror/state";
import { sectionHeadings } from "../highlightRange";
import {
  typstDecorationSpecs,
  typstHeadingPrefixRanges,
} from "../typst/decorationSpecs";
import type { Block as TypstBlock } from "../typst/parse";
import { typstLinkAt } from "../typst/parse";
import { addHeadingMark, removeHeadingMark } from "../typst/headingEdit";
import { typstIncludeAt } from "../typst/includes";
import type { DecorationKind } from "./decorationSpecs";
import {
  assetBaseField,
  showMarksField,
  typstFeaturesField,
} from "./editorFields";
import type {
  LanguageBackend,
  LinkTarget,
  SyntaxPass,
} from "./languageBackend";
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
  return typstBlocks(state.doc, state.field(typstFeaturesField));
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
  const fixed = typstHeadingPrefixRanges(blocks);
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

  linkAt(state, offset): LinkTarget | undefined {
    const features = state.field(typstFeaturesField);
    const source = docSource(state.doc);
    const link = features.link
      ? typstLinkAt(source, offset, features)
      : undefined;
    if (link) {
      return { kind: "external", href: link.href };
    }
    const include = features.hash ? typstIncludeAt(source, offset) : undefined;
    return include && { kind: "include", path: include.path };
  },

  headings: (state) => sectionHeadings(blocksOf(state)),

  graphicBlocks: () => [],

  headingKey: "=",

  addHeading(state, pos) {
    if (!state.field(typstFeaturesField).heading) {
      return undefined;
    }
    return addHeadingMark(docSource(state.doc), pos);
  },

  removeHeading(state, pos) {
    if (!state.field(typstFeaturesField).heading) {
      return undefined;
    }
    return removeHeadingMark(docSource(state.doc), pos);
  },

  toggleTodo: () => undefined,
};
