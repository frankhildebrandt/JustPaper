import { bindDebounce } from "./debounce";
import { linesPerPage } from "./caret";
import { renderTagBadges } from "./tagBadge";

const PALETTE_QUERY_DELAY_MS = 150;
const QUERIES_HINT = "⇥ nächstes Suchwort   ⇧⇥ zurück";
const LOAD_ERROR_TEXT = "Ergebnisse konnten nicht geladen werden.";

export type PaletteItem = {
  id: string;
  title: string;
  detail?: string;
  tags?: readonly string[];
  shortcut?: string;
};

/** How an item was picked: Mod-Enter and Mod-click ask for a new window. */
export type PickMode = { newWindow: boolean };

export type PaletteBinding = {
  open: (options: PaletteOpenOptions) => void;
  close: () => void;
  disconnect: () => void;
};

export type PaletteOpenOptions = {
  placeholder: string;
  /** The first stands in the input, selected for typing over; Tab goes on to the next. */
  queries?: readonly string[];
  load: (query: string) => Promise<PaletteItem[]> | PaletteItem[];
  onPick: (item: PaletteItem, mode: PickMode) => void;
  /** Shown in the results area when `load` returns no items. */
  emptyText?: string;
};

/**
 * Returns how many palette items Page Up/Down should skip, overlapping one.
 */
function resultsPageSize(results: HTMLElement): number {
  const first = results.children[0];
  const itemHeight = first instanceof HTMLElement ? first.offsetHeight : 0;
  if (itemHeight <= 0) {
    return 1;
  }
  return linesPerPage(results.clientHeight, itemHeight);
}

/**
 * Builds one result row; `onPick` runs on mouse down so focus stays put.
 */
function itemRow(
  item: PaletteItem,
  onPick: (item: PaletteItem, mode: PickMode) => void,
): HTMLLIElement {
  const li = document.createElement("li");
  li.className = "palette-item";
  const title = document.createElement("span");
  title.className = "palette-item-title";
  title.textContent = item.title;
  li.append(title);
  if (item.tags && item.tags.length > 0) {
    const badges = document.createElement("span");
    badges.className = "tag-badges";
    renderTagBadges(badges, item.tags);
    li.append(badges);
  }
  if (item.shortcut) {
    const shortcut = document.createElement("span");
    shortcut.className = "palette-item-shortcut";
    shortcut.textContent = item.shortcut;
    li.append(shortcut);
  }
  if (item.detail) {
    const detail = document.createElement("span");
    detail.className = "palette-item-detail";
    detail.textContent = item.detail;
    li.append(detail);
  }
  li.addEventListener("mousedown", (event) => {
    event.preventDefault();
    onPick(item, pickMode(event));
  });
  return li;
}

function pickMode(event: MouseEvent | KeyboardEvent): PickMode {
  return { newWindow: event.metaKey || event.ctrlKey };
}

/**
 * Builds the non-selectable status row for errors and empty results.
 */
function statusRow(text: string): HTMLLIElement {
  const li = document.createElement("li");
  li.className = "palette-status";
  li.setAttribute("role", "status");
  li.textContent = text;
  return li;
}

/**
 * Binds a paper overlay that filters items from a query and picks with Enter.
 * Typing refreshes after a short pause, Escape or leaving the palette closes
 * it, and Escape returns focus to where it was before opening.
 */
export function bindPalette(
  root: HTMLElement,
  queryInput: HTMLInputElement,
  results: HTMLElement,
): PaletteBinding {
  let active = 0;
  let items: PaletteItem[] = [];
  let loadedQuery = "";
  let session: PaletteOpenOptions | undefined;
  // An input, close or new command invalidates both a pending load and
  // any Enter key that was waiting to pick a result from it.
  let revision = 0;
  let pending = Promise.resolve();
  let returnFocus: HTMLElement | undefined;

  const refresh = (): void => {
    if (session) pending = load(session, queryInput.value, revision);
  };
  const typing = bindDebounce(refresh, PALETTE_QUERY_DELAY_MS);

  const close = (restoreFocus = true): void => {
    const wasOpen = !root.hidden;
    typing.cancel();
    revision++;
    session = undefined;
    items = [];
    root.hidden = true;
    queryInput.value = "";
    results.replaceChildren();
    const target = returnFocus;
    returnFocus = undefined;
    if (wasOpen && restoreFocus && target?.isConnected) {
      target.focus({ preventScroll: true });
    }
  };

  const pick = (item: PaletteItem, mode: PickMode): void => {
    if (!session || loadedQuery !== queryInput.value) return;
    const { onPick } = session;
    close();
    onPick(item, mode);
  };

  const showQuery = (query: string): void => {
    typing.cancel();
    revision++;
    queryInput.value = query;
    queryInput.select();
    refresh();
  };

  /** Goes on from the query in the input; a typed one leads to the first or last. */
  const stepQuery = (queries: readonly string[], isBack: boolean): void => {
    const at = queries.indexOf(queryInput.value);
    const next = isBack ? Math.max(at, 0) - 1 : at + 1;
    showQuery(queries.at(next % queries.length) ?? "");
  };

  const moveActive = (next: number): void => {
    if (items.length === 0) return;
    results.children[active]?.classList.remove("is-active");
    active = Math.max(0, Math.min(next, items.length - 1));
    const selected = results.children[active];
    selected.classList.add("is-active");
    selected.scrollIntoView({ block: "nearest" });
  };

  async function load(options: PaletteOpenOptions, query: string, id: number): Promise<void> {
    let next: PaletteItem[];
    let message = options.emptyText;
    try {
      next = await options.load(query);
    } catch {
      next = [];
      message = LOAD_ERROR_TEXT;
    }
    if (id !== revision) return;
    items = next;
    if (query !== loadedQuery) active = 0;
    loadedQuery = query;
    if (!items.length) {
      results.replaceChildren(...(message ? [statusRow(message)] : []));
      return;
    }
    results.replaceChildren(...items.map((item) => itemRow(item, pick)));
    moveActive(active);
  }

  const pickActive = async (mode: PickMode): Promise<void> => {
    const id = revision;
    await typing.flush();
    if (id !== revision) return;
    await pending;
    if (id === revision && items[active]) pick(items[active], mode);
  };

  const onWheel = (event: WheelEvent): void => {
    event.stopPropagation();
    if (results.contains(event.target as Node)) {
      return;
    }
    results.scrollTop += event.deltaY;
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (root.hidden) {
      return;
    }
    const count = items.length;
    switch (event.key) {
      case "Escape":
        event.preventDefault();
        close();
        return;
      case "ArrowDown":
        event.preventDefault();
        moveActive((active + 1) % Math.max(count, 1));
        return;
      case "ArrowUp":
        event.preventDefault();
        moveActive((active - 1 + count) % Math.max(count, 1));
        return;
      case "PageDown":
      case "PageUp":
        event.preventDefault();
        moveActive(active + (event.key === "PageDown" ? 1 : -1) * resultsPageSize(results));
        return;
      case "Tab":
        if (session?.queries?.length) {
          event.preventDefault();
          stepQuery(session.queries, event.shiftKey);
        }
        return;
      case "Enter":
        event.preventDefault();
        void pickActive(pickMode(event));
    }
  };

  const onInput = (): void => {
    revision++;
    typing.schedule();
  };

  const onRootMouseDown = (event: MouseEvent): void => {
    if (event.target !== queryInput) {
      event.preventDefault();
    }
  };

  const onFocusOut = (event: FocusEvent): void => {
    const next = event.relatedTarget;
    if (next instanceof Node && root.contains(next)) {
      return;
    }
    if (next instanceof HTMLElement) {
      close(false);
    }
  };

  const onDocumentPointerDown = (event: PointerEvent): void => {
    if (root.hidden || root.contains(event.target as Node)) {
      return;
    }
    close();
  };

  queryInput.addEventListener("input", onInput);
  queryInput.addEventListener("keydown", onKeyDown);
  root.addEventListener("wheel", onWheel, { passive: true });
  root.addEventListener("mousedown", onRootMouseDown);
  root.addEventListener("focusout", onFocusOut);
  document.addEventListener("pointerdown", onDocumentPointerDown, true);

  return {
    open: (options: PaletteOpenOptions): void => {
      if (root.hidden) {
        returnFocus = focusedElement();
      }
      session = options;
      items = [];
      results.replaceChildren();
      active = 0;
      loadedQuery = "";
      queryInput.placeholder = options.placeholder;
      root.dataset.hint = (options.queries?.length ?? 0) > 1 ? QUERIES_HINT : "";
      root.hidden = false;
      queryInput.focus();
      showQuery(options.queries?.[0] ?? "");
    },
    close: (): void => close(),
    disconnect: (): void => {
      queryInput.removeEventListener("input", onInput);
      queryInput.removeEventListener("keydown", onKeyDown);
      root.removeEventListener("wheel", onWheel);
      root.removeEventListener("mousedown", onRootMouseDown);
      root.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("pointerdown", onDocumentPointerDown, true);
      close(false);
    },
  };
}

function focusedElement(): HTMLElement | undefined {
  const element = document.activeElement;
  return element instanceof HTMLElement && element !== document.body ? element : undefined;
}
