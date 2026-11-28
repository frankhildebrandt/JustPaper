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
import type { LanguageBackend, LinkTarget } from "./languageBackend";
import { docSource, typstBlocks } from "./parsedDoc";
import { atomicRangesOf } from "./syntaxReveal";

const ATOMIC_KINDS = new Set<DecorationKind>([
  "hide",
  "linebreak-widget",
  "glyph-widget",
  "image-widget",
  "hr-widget",
  "table-widget",
]);

function blocksOf(state: EditorState): TypstBlock[] {
  return typstBlocks(state.doc, state.field(typstFeaturesField));
}

/**
 * Typst on top of the cached Typst parse. It has no graphic blocks or todos.
 */
export const typstBackend: LanguageBackend = {
  decorate(state, caret, trace) {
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
  },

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
