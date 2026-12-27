import {
  EditorState,
  type ChangeSet,
  type Extension,
  type Text,
} from "@codemirror/state";
import { touches, type SourceRange } from "../highlightRange";
import { parseTypst, type Block as TypstBlock } from "../typst/parse";
import type { Block } from "./parse";
import {
  parseMarkdownDoc,
  type MarkdownParse,
  type PreviousParse,
} from "./syntax/parseDoc";

type Lineage = { base: Text; changes: ChangeSet };

const sources = new WeakMap<Text, string>();
const markdownCache = new WeakMap<Text, MarkdownParse>();
const typstCache = new WeakMap<Text, TypstBlock[]>();
const lineage = new WeakMap<Text, Lineage>();

/**
 * Returns the document text, flattened once per immutable document version.
 */
export function docSource(doc: Text): string {
  let source = sources.get(doc);
  if (source === undefined) {
    source = doc.toString();
    sources.set(doc, source);
  }
  return source;
}

/**
 * Returns the markdown blocks of `doc`, parsed once per document version,
 * so decorations, atomic ranges and key handlers share one parse.
 * A version reached through tracked edits re-parses only the edited regions.
 */
export function markdownBlocks(doc: Text): Block[] {
  return markdownParse(doc).blocks;
}

/**
 * Returns the blocks of the top-level nodes around `range`. The search passes
 * over all nodes but builds no blocks for the others, which is what would cost
 * time in a long document. A block may reach one character beyond its node,
 * the line break.
 */
export function markdownBlocksAt(doc: Text, range: SourceRange): Block[] {
  return markdownParse(doc)
    .regions.filter(({ from, to }) => touches({ from, to: to + 1 }, range))
    .flatMap((region) => region.blocks);
}

/**
 * Returns the cached markdown parse of `doc` with its top-level regions.
 */
export function markdownParse(doc: Text): MarkdownParse {
  const hit = markdownCache.get(doc);
  if (hit) {
    return hit;
  }
  const parsed = parseMarkdownDoc(doc, previousParse(doc), docSource(doc));
  markdownCache.set(doc, parsed);
  lineage.delete(doc);
  return parsed;
}

/**
 * Returns the Typst blocks of `doc`, parsed once per document version.
 */
export function typstBlocks(doc: Text): TypstBlock[] {
  const hit = typstCache.get(doc);
  if (hit) {
    return hit;
  }
  const parsed = parseTypst(docSource(doc));
  typstCache.set(doc, parsed);
  return parsed;
}

/**
 * Remembers how each new document version derives from a parsed one, so its
 * markdown parse can reuse the earlier syntax tree.
 */
export function trackDocEdits(): Extension {
  return EditorState.transactionExtender.of((transaction) => {
    if (transaction.docChanged) {
      recordEdit(transaction.startState.doc, transaction.newDoc, transaction.changes);
    }
    return null;
  });
}

/**
 * Links `next` to the nearest parsed ancestor of `prev`, composing the edits
 * in between. Versions without a parsed ancestor are not tracked.
 */
function recordEdit(prev: Text, next: Text, changes: ChangeSet): void {
  if (markdownCache.has(prev)) {
    lineage.set(next, { base: prev, changes });
    return;
  }
  const origin = lineage.get(prev);
  if (origin) {
    lineage.set(next, {
      base: origin.base,
      changes: origin.changes.compose(changes),
    });
  }
}

/** The parsed ancestor of `doc` and the edits since. */
function previousParse(doc: Text): PreviousParse | undefined {
  const origin = lineage.get(doc);
  const parse = origin && markdownCache.get(origin.base);
  return parse && { parse, changes: origin.changes };
}
