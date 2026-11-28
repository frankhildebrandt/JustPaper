import type { SyntaxNode } from "@lezer/common";
import { parseWikiLink } from "../../wikiLink";
import type { InlineSpan, LinkSpan, MarkedSpan, WikiSpan } from "../ast";
import type { MarkdownFeatures } from "../features";

/** What mapping needs: the parsed source text and the feature flags. */
export type MapContext = {
  source: string;
  features: MarkdownFeatures;
};

/** Inline node names that map to something other than plain text. */
export const STRUCTURED_INLINE = new Set([
  "Emphasis",
  "StrongEmphasis",
  "InlineCode",
  "Link",
  "Image",
  "WikiLink",
  "Escape",
]);

/**
 * Returns the child nodes of `node` in document order.
 */
export function childNodes(node: SyntaxNode): SyntaxNode[] {
  const children: SyntaxNode[] = [];
  for (let child = node.firstChild; child; child = child.nextSibling) {
    children.push(child);
  }
  return children;
}

/**
 * Maps the inline `nodes` that start inside `[from, to)` to spans. Gaps
 * between nodes become text; an escape's backslash is left uncovered so
 * renderers show only the escaped character.
 */
export function inlineSpans(
  nodes: readonly SyntaxNode[],
  from: number,
  to: number,
  cx: MapContext,
): InlineSpan[] {
  const spans: InlineSpan[] = [];
  let cursor = from;
  for (const node of nodes) {
    if (node.from < from || node.from >= to) {
      continue;
    }
    pushText(spans, cursor, node.from);
    for (const span of inlineNode(node, cx)) {
      pushSpan(spans, span);
    }
    cursor = Math.max(cursor, node.to);
  }
  /** Appends the text `[from, to)`, if not empty. */
  pushText(spans, cursor, to);
  return spans;
}

/**
 * Maps one inline node; disabled or invalid constructs fall back to text.
 */
function inlineNode(node: SyntaxNode, cx: MapContext): InlineSpan[] {
  switch (node.name) {
    case "Emphasis":
      return cx.features.em ? [markedSpan(node, "em", cx)] : flattened(node, cx);
    case "StrongEmphasis":
      return cx.features.strong
        ? [markedSpan(node, "strong", cx)]
        : flattened(node, cx);
    case "InlineCode":
      return [markedSpan(node, "code", cx)];
    case "Link":
    case "Image":
      return linkSpans(node, cx);
    case "WikiLink":
      return [wikiSpan(node, cx)];
    case "Escape":
      return [{ kind: "text", from: node.from + 1, to: node.to }];
    default:
      return [{ kind: "text", from: node.from, to: node.to }];
  }
}

/**
 * Emphasis or code span: the first and last child are its delimiter runs.
 */
function markedSpan(
  node: SyntaxNode,
  kind: MarkedSpan["kind"],
  cx: MapContext,
): MarkedSpan {
  const open = node.firstChild!;
  const close = node.lastChild!;
  return {
    kind,
    from: node.from,
    to: node.to,
    markOpen: { from: open.from, to: open.to },
    markClose: { from: close.from, to: close.to },
    children:
      kind === "code"
        ? []
        : inlineSpans(childNodes(node), open.to, close.from, cx),
  };
}

/**
 * The node's content without its own meaning (delimiters become text).
 */
function flattened(node: SyntaxNode, cx: MapContext): InlineSpan[] {
  return inlineSpans(childNodes(node), node.from, node.to, cx);
}

/**
 * Maps a link or image. Links need an http(s) destination; images reject
 * empty and `javascript:` sources. Anything else stays text.
 */
function linkSpans(node: SyntaxNode, cx: MapContext): InlineSpan[] {
  const kind = node.name === "Image" ? "image" : "link";
  const marks = node.getChildren("LinkMark");
  const labelClose = marks[1];
  const url = node.getChild("URL");
  const dest = url
    ? { from: url.from, to: url.to }
    : { from: marks[2].to, to: marks[2].to };
  const href = destinationHref(cx.source.slice(dest.from, dest.to));
  if (!acceptsHref(kind, href)) {
    return flattened(node, cx);
  }
  const label = { from: marks[0].to, to: labelClose.from };
  const span: LinkSpan = {
    kind,
    from: node.from,
    to: node.to,
    href,
    alt: cx.source.slice(label.from, label.to),
    markOpen: { from: node.from, to: label.from },
    markClose: { from: labelClose.from, to: node.to },
    label,
    dest,
  };
  return [span];
}

/** The link target without the `<…>` brackets. */
function destinationHref(raw: string): string {
  return raw.startsWith("<") && raw.endsWith(">") ? raw.slice(1, -1) : raw;
}

/** Links need http(s); images reject empty and `javascript:` sources. */
function acceptsHref(kind: LinkSpan["kind"], href: string): boolean {
  if (kind === "link") {
    return href.startsWith("https://") || href.startsWith("http://");
  }
  return href.length > 0 && !href.toLowerCase().startsWith("javascript:");
}

/**
 * Wiki link with its `[[`/`]]` marks, visible label, and the hidden
 * `target|` prefix of an aliased link.
 */
function wikiSpan(node: SyntaxNode, cx: MapContext): WikiSpan {
  const raw = cx.source.slice(node.from, node.to);
  const link = parseWikiLink(raw, 0)!;
  const innerFrom = node.from + 2;
  const innerTo = node.to - 2;
  const pipe = raw.indexOf("|");
  const pipeAt = pipe === -1 ? undefined : node.from + pipe;
  return {
    kind: "wiki",
    from: node.from,
    to: node.to,
    target: link.target,
    alias: pipeAt === undefined ? undefined : link.alias,
    markOpen: { from: node.from, to: innerFrom },
    markClose: { from: innerTo, to: node.to },
    label: { from: pipeAt === undefined ? innerFrom : pipeAt + 1, to: innerTo },
    suppress:
      pipeAt === undefined ? undefined : { from: innerFrom, to: pipeAt + 1 },
  };
}

function pushText(spans: InlineSpan[], from: number, to: number): void {
  if (to > from) {
    pushSpan(spans, { kind: "text", from, to });
  }
}

/**
 * Appends `span`, merging it into a directly preceding text span.
 */
function pushSpan(spans: InlineSpan[], span: InlineSpan): void {
  const last = spans[spans.length - 1];
  if (span.kind === "text" && last?.kind === "text" && last.to === span.from) {
    last.to = span.to;
    return;
  }
  spans.push(span);
}
