import type { EditorState } from "@codemirror/state";
import { sectionHeadings } from "../highlightRange";
import { addAtxHash, removeAtxHash } from "./atxEdit";
import {
  decorationSpecs,
  headingPrefixRanges,
  todoBoxRanges,
  type DecorationKind,
} from "./decorationSpecs";
import {
  featuresField,
  graphicField,
  showMarksField,
} from "./editorFields";
import type { LanguageBackend, LinkTarget } from "./languageBackend";
import { externalLinkAt, wikiLinkSpanAt } from "./linkAt";
import type { Block } from "./parse";
import { docSource, markdownBlocks } from "./parsedDoc";
import { atomicRangesOf } from "./syntaxReveal";
import { todoToggleOnLine } from "./todoToggle";

const ATOMIC_KINDS = new Set<DecorationKind>(["hide"]);

function blocksOf(state: EditorState): Block[] {
  return markdownBlocks(state.doc, state.field(featuresField));
}

/**
 * Markdown on top of the cached Lezer parse.
 */
export const markdownBackend: LanguageBackend = {
  decorate(state, caret, trace) {
    const blocks = blocksOf(state);
    const specs = decorationSpecs(blocks, {
      showMarks: state.field(showMarksField),
      graphic: state.field(graphicField),
      source: docSource(state.doc),
      caret,
      trace,
    });
    const fixed = [...headingPrefixRanges(blocks), ...todoBoxRanges(blocks)];
    return { specs, atomic: atomicRangesOf(specs, ATOMIC_KINDS, fixed) };
  },

  linkAt(state, offset): LinkTarget | undefined {
    const blocks = blocksOf(state);
    const wiki = wikiLinkSpanAt(blocks, offset);
    if (wiki) {
      return { kind: "wiki", target: wiki.target };
    }
    const link = externalLinkAt(blocks, offset);
    return link && { kind: "external", href: link.href };
  },

  headings: (state) => sectionHeadings(blocksOf(state)),

  graphicBlocks: (state) =>
    blocksOf(state).filter(
      (block) =>
        block.kind === "table" ||
        block.kind === "codeblock" ||
        block.kind === "hr",
    ),

  headingKey: "#",

  addHeading(state, pos) {
    if (!state.field(featuresField).heading) {
      return undefined;
    }
    return addAtxHash(docSource(state.doc), pos, blocksOf(state));
  },

  removeHeading(state, pos) {
    if (!state.field(featuresField).heading) {
      return undefined;
    }
    return removeAtxHash(docSource(state.doc), pos, blocksOf(state));
  },

  toggleTodo(state, pos) {
    if (!state.field(featuresField).todo) {
      return undefined;
    }
    const line = state.doc.lineAt(pos);
    return todoToggleOnLine(blocksOf(state), line.from, line.to);
  },
};
