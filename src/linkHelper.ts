import { baseName, dirName } from "./projectPath";

export type LinkHelperAnchor = {
  left: number;
  top: number;
};

export type LinkHelperBinding = {
  show: (items: readonly string[], anchor: LinkHelperAnchor) => void;
  position: (anchor: LinkHelperAnchor) => void;
  hide: () => void;
  moveActive: (step: 1 | -1) => void;
  isOpen: () => boolean;
  activeItem: () => string | undefined;
};

/**
 * Binds a caret-anchored dropdown that lists fuzzy wiki-link candidates.
 */
export function bindLinkHelper(
  root: HTMLElement,
  results: HTMLElement,
  onPick: (item: string) => void,
): LinkHelperBinding {
  let items: readonly string[] = [];
  let active = 0;

  const hide = (): void => {
    items = [];
    active = 0;
    root.hidden = true;
    results.replaceChildren();
  };

  const scrollActiveIntoView = (): void => {
    const selected = results.children[active];
    if (!(selected instanceof HTMLElement)) {
      return;
    }
    const top = selected.offsetTop;
    const bottom = top + selected.offsetHeight;
    if (top < root.scrollTop) {
      root.scrollTop = top;
      return;
    }
    if (bottom > root.scrollTop + root.clientHeight) {
      root.scrollTop = bottom - root.clientHeight;
    }
  };

  const position = (anchor: LinkHelperAnchor): void => {
    root.style.left = `${Math.round(anchor.left)}px`;
    root.style.top = `${Math.round(anchor.top)}px`;
  };

  const renderItem = (item: string, index: number): HTMLLIElement => {
    const li = document.createElement("li");
    li.className = "link-helper-item";
    li.classList.toggle("is-active", index === active);
    const dir = dirName(item);
    const nameEl = document.createElement("span");
    nameEl.className = "link-helper-item-name";
    nameEl.textContent = baseName(item);
    li.append(nameEl);
    if (dir.length > 0) {
      const dirEl = document.createElement("span");
      dirEl.className = "link-helper-item-path";
      dirEl.textContent = dir;
      li.append(dirEl);
    }
    li.addEventListener("mousedown", (event) => {
      event.preventDefault();
      onPick(item);
    });
    return li;
  };

  return {
    show: (next, anchor): void => {
      if (!next.length) {
        hide();
        return;
      }
      items = next;
      active = 0;
      root.hidden = false;
      position(anchor);
      results.replaceChildren(...items.map(renderItem));
      scrollActiveIntoView();
    },
    position,
    hide,
    moveActive: (step): void => {
      if (!items.length) return;
      results.children[active].classList.remove("is-active");
      active = (active + step + items.length) % items.length;
      results.children[active].classList.add("is-active");
      scrollActiveIntoView();
    },
    isOpen: (): boolean => items.length > 0,
    activeItem: (): string | undefined => items[active],
  };
}
