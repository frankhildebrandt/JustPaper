import type { EditorState } from "@codemirror/state";
import { sectionHeadings } from "../highlightRange";
import { headingPrefixRanges } from "./blockDecorations";
import { addHeadingMark, removeHeadingMark } from "./headingEdit";
import {
  decorationSpecs,
  todoBoxRanges,
  type DecorationKind,
} from "./decorationSpecs";
import { featuresField, graphicField, showMarksField } from "./editorFields";
import type { LanguageBackend, SyntaxPass } from "./languageBackend";
import { linkAt } from "./linkAt";
import type { Block } from "./parse";
import { docSource, markdownBlocks, markdownParse } from "./parsedDoc";
import { atomicRangesOf, type RevealTrace } from "./syntaxReveal";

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

  linkAt: (state, offset) => linkAt(blocksOf(state), offset),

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
    return addHeadingMark(docSource(state.doc), blocksOf(state), pos, "#");
  },

  removeHeading(state, pos) {
    if (!state.field(featuresField).heading) {
      return undefined;
    }
    return removeHeadingMark(blocksOf(state), pos, "#");
  },

  toggleTodo(state, pos) {
    if (!state.field(featuresField).todo) {
      return undefined;
    }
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
