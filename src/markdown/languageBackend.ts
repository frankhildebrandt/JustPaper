import type { EditorState } from "@codemirror/state";
import type { SectionHeading, SourceRange } from "../highlightRange";
import type { DecorationSpec } from "./decorationSpecs";
import type { Block } from "./parse";
import type { RevealTrace, SyntaxRange } from "./syntaxReveal";

export type LinkTarget =
  | { kind: "external"; href: string }
  | { kind: "wiki"; target: string }
  | { kind: "include"; path: string };

/** A replacement plus the caret position after it. */
export type TextEdit = {
  from: number;
  to: number;
  insert: string;
  caret?: number;
};

/** One decoration pass: what to draw and which ranges the caret skips. */
export type SyntaxPass = {
  specs: DecorationSpec[];
  atomic: SyntaxRange[];
};

/**
 * A part of the document whose decorations are built on their own. All
 * decorations and caret questions of a region stay inside `[from, to + 1)`.
 */
export type SyntaxRegion = {
  from: number;
  to: number;
  /** Re-parsed for this document version, so earlier decorations are stale. */
  fresh: boolean;
  /** Decorations for the caret at `caret`; caret questions go to `trace`. */
  decorate(caret: number, trace: RevealTrace): SyntaxPass;
};

/**
 * Everything the paper editor needs from a document language, so the
 * editor itself never branches on the language.
 */
export type LanguageBackend = {
  /** The document's decoration regions in order. */
  regions(state: EditorState): SyntaxRegion[];
  /** The link, wiki link or include to follow at `offset`. */
  linkAt(state: EditorState, offset: number): LinkTarget | undefined;
  /** Headings from the cached parse; with `range`, only those around it. */
  headings(state: EditorState, range?: SourceRange): SectionHeading[];
  /** Code, tables, and frontmatter around `range`, which the writing aids skip. */
  nonProse(state: EditorState, range: SourceRange): SourceRange[];
  /** Code, addresses, link targets, and commands within the prose of `range`. */
  inlineMarkup(state: EditorState, range: SourceRange): SourceRange[];
  /** Markdown blocks drawn as graphic widgets (tables, code, rules). */
  graphicBlocks(state: EditorState): Block[];
  /** Key that adds a heading level (`#` / `=`). */
  headingKey: string;
  /** Adds a heading level at `pos`, if the language allows. */
  addHeading(state: EditorState, pos: number): TextEdit | undefined;
  /** Removes a heading level at `pos`, if the caret sits in the prefix. */
  removeHeading(state: EditorState, pos: number): TextEdit | undefined;
  /** Flips the task box on the line holding `pos`. */
  toggleTodo(state: EditorState, pos: number): TextEdit | undefined;
};
