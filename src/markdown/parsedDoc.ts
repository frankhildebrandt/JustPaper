import {
  EditorState,
  type ChangeSet,
  type Extension,
  type Text,
} from "@codemirror/state";
import type { TypstFeatures } from "../typst/features";
import { parseTypst, type Block as TypstBlock } from "../typst/parse";
import type { MarkdownFeatures } from "./features";
import type { Block } from "./parse";
import {
  parseMarkdownDoc,
  type MarkdownParse,
  type PreviousParse,
} from "./syntax/parseDoc";

type Parsed<F, P> = { features: F; parsed: P };
type Lineage = { base: Text; changes: ChangeSet };

const sources = new WeakMap<Text, string>();
const markdownCache = new WeakMap<Text, Parsed<MarkdownFeatures, MarkdownParse>>();
const typstCache = new WeakMap<Text, Parsed<TypstFeatures, TypstBlock[]>>();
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
 * Returns the markdown blocks of `doc`, parsed once per document version and
 * feature set so decorations, atomic ranges and key handlers share one parse.
 * A version reached through tracked edits re-parses only the edited regions.
 */
export function markdownBlocks(doc: Text, features: MarkdownFeatures): Block[] {
  return markdownParse(doc, features).blocks;
}

/**
 * Returns the cached markdown parse of `doc` with its top-level regions.
 */
export function markdownParse(
  doc: Text,
  features: MarkdownFeatures,
): MarkdownParse {
  const hit = markdownCache.get(doc);
  if (hit && hit.features === features) {
    return hit.parsed;
  }
  const parsed = parseMarkdownDoc(
    doc,
    features,
    previousParse(doc, features),
    docSource(doc),
  );
  markdownCache.set(doc, { features, parsed });
  lineage.delete(doc);
  return parsed;
}

/**
 * Returns the Typst blocks of `doc`, parsed once per document version and feature set.
 */
export function typstBlocks(doc: Text, features: TypstFeatures): TypstBlock[] {
  const hit = typstCache.get(doc);
  if (hit && hit.features === features) {
    return hit.parsed;
  }
  const parsed = parseTypst(docSource(doc), features);
  typstCache.set(doc, { features, parsed });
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

/** The parsed ancestor of `doc` and the edits since, if it used `features`. */
function previousParse(
  doc: Text,
  features: MarkdownFeatures,
): PreviousParse | undefined {
  const origin = lineage.get(doc);
  const base = origin && markdownCache.get(origin.base);
  if (!origin || !base || base.features !== features) {
    return undefined;
  }
  return { parse: base.parsed, changes: origin.changes };
}
