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
import type {
  LanguageBackend,
  LinkTarget,
  SyntaxPass,
} from "./languageBackend";
import { externalLinkAt, wikiLinkSpanAt } from "./linkAt";
import type { Block } from "./parse";
import { docSource, markdownBlocks, markdownParse } from "./parsedDoc";
import { atomicRangesOf, type RevealTrace } from "./syntaxReveal";
import { todoToggleOnLine } from "./todoToggle";

const ATOMIC_KINDS = new Set<DecorationKind>(["hide"]);

/** The cached markdown blocks of `state`. */
function blocksOf(state: EditorState): Block[] {
  return markdownBlocks(state.doc, state.field(featuresField));
}

/**
 * Decoration specs and atomic ranges of `blocks` for the caret at `caret`.
 */
function decorate(
  state: EditorState,
  blocks: Block[],
  caret: number,
  trace: RevealTrace,
): SyntaxPass {
  const specs = decorationSpecs(blocks, {
    showMarks: state.field(showMarksField),
    graphic: state.field(graphicField),
    source: docSource(state.doc),
    caret,
    trace,
  });
  const fixed = [...headingPrefixRanges(blocks), ...todoBoxRanges(blocks)];
  return { specs, atomic: atomicRangesOf(specs, ATOMIC_KINDS, fixed) };
}

/**
 * Markdown on top of the cached Lezer parse, one region per top-level node.
 */
export const markdownBackend: LanguageBackend = {
  regions(state) {
    const parse = markdownParse(state.doc, state.field(featuresField));
    return parse.regions.map((region) => ({
      from: region.from,
      to: region.to,
      fresh: region.fresh,
      decorate: (caret, trace) => decorate(state, region.blocks, caret, trace),
    }));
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
