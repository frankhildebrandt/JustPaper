type ElementOptions = {
  className?: string;
  text?: string;
  attrs?: Record<string, string>;
};

/**
 * Creates an element with class, text, attributes, and children in one call.
 */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: ElementOptions = {},
  children: readonly Node[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (options.className !== undefined) {
    node.className = options.className;
  }
  if (options.text !== undefined) {
    node.textContent = options.text;
  }
  for (const [name, value] of Object.entries(options.attrs ?? {})) {
    node.setAttribute(name, value);
  }
  node.append(...children);
  return node;
}

/**
 * Creates a plain button carrying a focus key, so focus survives re-renders.
 */
export function button(focusKey: string, options: ElementOptions, onClick: () => void): HTMLButtonElement {
  const node = el("button", { ...options, attrs: { type: "button", "data-focus": focusKey, ...options.attrs } });
  node.addEventListener("click", onClick);
  return node;
}
