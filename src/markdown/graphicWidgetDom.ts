export const GRAPHIC_SELECTOR = ".md-table-wrap, .md-code-card, .md-hr-wrap";

/**
 * Resolves the graphic widget under a CodeMirror `domAtPos` result.
 * When CM reports `.cm-content` + child index (block widgets), uses that child
 * only — never `querySelector` on content, which would hit an earlier widget.
 */
export function graphicWidgetFromDomPos(
  node: Node,
  offset: number,
): HTMLElement | null {
  if (node instanceof Element && node.classList.contains("cm-content")) {
    const child = node.childNodes[offset] ?? node.childNodes[offset - 1];
    if (!(child instanceof HTMLElement)) return null;
    return child.matches(GRAPHIC_SELECTOR)
      ? child
      : child.querySelector<HTMLElement>(GRAPHIC_SELECTOR);
  }
  const element = node instanceof Element ? node : node.parentElement;
  return element?.closest<HTMLElement>(GRAPHIC_SELECTOR) ?? null;
}
