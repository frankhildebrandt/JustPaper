import type { EditorState } from "@codemirror/state";
import { sectionHeadings } from "../highlightRange";
import { headingPrefixRanges } from "./blockDecorations";
import { addHeadingMark, removeHeadingMark } from "./headingEdit";
import {
  decorationSpecs,
  todoBoxRanges,
  type DecorationKind,
} from "./decorationSpecs";
import { graphicField, showMarksField } from "./editorFields";
import type { LanguageBackend, SyntaxPass } from "./languageBackend";
import { linkAt } from "./linkAt";
import { markdownMarkup } from "./markdownMarkup";
import type { Block } from "./parse";
import { docSource, markdownBlocks, markdownParse } from "./parsedDoc";
import { atomicRangesOf, type RevealTrace } from "./syntaxReveal";

const NON_PROSE = new Set<Block["kind"]>(["codeblock", "frontmatter", "table"]);
const ATOMIC_KINDS = new Set<DecorationKind>(["hide"]);

/** The cached markdown blocks of `state`. */
function blocksOf(state: EditorState): Block[] {
  return markdownBlocks(state.doc);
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
    const parse = markdownParse(state.doc);
    return parse.regions.map((region) => ({
      from: region.from,
      to: region.to,
      fresh: region.fresh,
      decorate: (caret, trace) => decorate(state, region.blocks, caret, trace),
    }));
  },

  linkAt: (state, offset) => linkAt(blocksOf(state), offset),

  headings: (state) => sectionHeadings(blocksOf(state)),

  nonProse: (state) => blocksOf(state).filter((block) => NON_PROSE.has(block.kind)),

  inlineMarkup: (state, range) => markdownMarkup(state.doc, range),

  graphicBlocks: (state) =>
    blocksOf(state).filter(
      (block) =>
        block.kind === "table" ||
        block.kind === "codeblock" ||
        block.kind === "hr",
    ),

  headingKey: "#",

  addHeading(state, pos) {
    return addHeadingMark(docSource(state.doc), blocksOf(state), pos, "#");
  },

  removeHeading(state, pos) {
    return removeHeadingMark(blocksOf(state), pos, "#");
  },

  toggleTodo(state, pos) {
    const line = state.doc.lineAt(pos);
    const task = blocksOf(state).find(
      (block) =>
        block.kind === "todo" &&
        block.box.from >= line.from &&
        block.box.from <= line.to,
    );
    if (task?.kind !== "todo") return undefined;
    const from = task.box.from + 1;
    return { from, to: from + 1, insert: task.checked ? " " : "x" };
  },
};
