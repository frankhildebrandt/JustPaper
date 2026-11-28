import type { EditorState } from "@codemirror/state";
import type { SectionHeading } from "../highlightRange";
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
 * Everything the paper editor needs from a document language, so the
 * editor itself never branches on the language.
 */
export type LanguageBackend = {
  /** Decorations for the caret at `caret`; caret questions go to `trace`. */
  decorate(state: EditorState, caret: number, trace: RevealTrace): SyntaxPass;
  /** The link, wiki link or include to follow at `offset`. */
  linkAt(state: EditorState, offset: number): LinkTarget | undefined;
  /** Headings for headline highlighting, from the cached parse. */
  headings(state: EditorState): SectionHeading[];
  /** Markdown blocks drawn as graphic widgets (tables, code, rules). */
  graphicBlocks(state: EditorState): Block[];
  /** Key that adds a heading level (`#` / `=`). */
  headingKey: string;
  /** Adds a heading level at `pos`, if the language and features allow. */
  addHeading(state: EditorState, pos: number): TextEdit | undefined;
  /** Removes a heading level at `pos`, if the caret sits in the prefix. */
  removeHeading(state: EditorState, pos: number): TextEdit | undefined;
  /** Flips the task box on the line holding `pos`. */
  toggleTodo(state: EditorState, pos: number): TextEdit | undefined;
};
