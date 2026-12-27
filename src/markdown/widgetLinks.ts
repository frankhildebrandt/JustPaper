import { openExternalUrl } from "./openExternalUrl";

/**
 * Renders a link label as a non-navigating element; the href lives in
 * `data-href` so a click can never send the app webview to the site.
 */
export function linkElement(text: string, href: string): HTMLElement {
  const el = document.createElement("span");
  el.className = "md-link";
  el.textContent = text;
  el.dataset.href = href;
  return el;
}

/**
 * Href of the widget link hit by a follow gesture (primary Cmd/Ctrl-click,
 * the same gesture that follows inline links), otherwise undefined.
 */
export function followHrefAt(event: MouseEvent): string | undefined {
  if (event.button !== 0 || !(event.metaKey || event.ctrlKey)) {
    return undefined;
  }
  if (!(event.target instanceof Element)) return undefined;
  return event.target.closest<HTMLElement>("[data-href]")?.dataset.href;
}

/**
 * Opens widget links under `root` in the system browser on the follow gesture.
 */
export function bindLinkFollow(root: HTMLElement): void {
  root.addEventListener("click", (event) => {
    const href = followHrefAt(event);
    if (href === undefined) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    void openExternalUrl(href);
  });
}
