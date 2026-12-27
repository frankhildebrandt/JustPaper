import { button, el } from "./dom";
import { panelTitle, type TextPanel } from "./textPanel";

/** One word to pick; `label` stands beside it, and `hint` is told only when asked for. */
export type WordChoice = { text: string; label?: string; hint?: string };

/** A quiet group is set apart by a line and tells its title to screen readers only. */
export type WordGroup = { title: string; isQuiet?: boolean; words: readonly WordChoice[] };

/** What was found, below a note on it or on why there is nothing. */
export type WordResults = { groups: readonly WordGroup[]; note: string };

export type WordPanelOptions = {
  title: string;
  /** Words to look up, the likeliest first. */
  queries: readonly string[];
  load: (query: string) => Promise<WordResults>;
  onPick: (word: string) => void;
  onLeave: () => void;
};

export type WordPanel = {
  open: (options: WordPanelOptions) => void;
  /** Tells what picking a word will do. */
  showEffect: (text: string) => void;
};

const EFFECT_ID = "word-panel-effect";

/** Only a wait that the writer notices is worth a word. */
const LOADING_NOTE_DELAY_MS = 200;
const LOADING_NOTE = "Wörterbuch wird geladen …";
const FAILED: WordResults = { groups: [], note: "Das Wörterbuch konnte nicht geladen werden." };

/**
 * Lists words for a word below the text, in groups. The word can be changed, or
 * replaced by one of the others on offer. Enter in the field picks the first
 * result, and picking closes the panel.
 */
export function createWordPanel(panel: TextPanel, label: string): WordPanel {
  let session: WordPanelOptions | undefined;
  const effect = el("p", { className: "word-panel-effect", attrs: { id: EFFECT_ID } });
  const results = el("div", { className: "word-panel-results" });

  const leave = (): void => {
    const left = session;
    session = undefined;
    left?.onLeave();
  };
  const area = panel.area(label, leave);

  const open = (options: WordPanelOptions): void => {
    leave();
    session = options;
    let found: readonly WordGroup[] = [];
    let pending = Promise.resolve();
    let searches = 0;
    let loadingNote: ReturnType<typeof setTimeout> | undefined;

    const pick = (word: string): void => {
      options.onPick(word);
      area.close();
    };
    const input = el("input", {
      className: "word-panel-query",
      attrs: { "aria-label": options.title, "aria-describedby": EFFECT_ID, spellcheck: "false", autocomplete: "off" },
    });
    const others = options.queries.length < 2 ? [] : options.queries.map((query) => queryButton(query, () => look(query)));

    /** Empties the list, and says so once the results are long in coming. */
    const showLoading = (): void => {
      if (loadingNote !== undefined) {
        return;
      }
      results.replaceChildren();
      loadingNote = setTimeout(() => {
        if (session === options) {
          results.replaceChildren(noteOf(LOADING_NOTE));
        }
      }, LOADING_NOTE_DELAY_MS);
    };
    const refresh = async (): Promise<void> => {
      const query = input.value;
      const search = (searches += 1);
      found = [];
      showLoading();
      others.forEach((other) => other.setAttribute("aria-pressed", String(other.textContent === query)));
      const { groups, note } = await options.load(query).catch(() => FAILED);
      if (session === options && search === searches) {
        clearTimeout(loadingNote);
        loadingNote = undefined;
        found = groups;
        results.replaceChildren(...(note === "" ? [] : [noteOf(note)]), ...groups.map((group) => groupOf(group, pick)));
      }
    };
    const look = (query: string): void => {
      input.value = query;
      input.focus();
      input.select();
      pending = refresh();
    };
    const pickFirst = async (): Promise<void> => {
      const asked = pending;
      await asked;
      const first = found[0]?.words[0];
      if (session === options && asked === pending && first) {
        pick(first.text);
      }
    };

    input.addEventListener("input", () => {
      pending = refresh();
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        void pickFirst();
      }
    });
    const queries = el("div", { className: "word-panel-queries" }, [input, el("div", { className: "word-panel-others" }, others)]);
    area.show([panelTitle(options.title), queries], [effect, results]);
    look(options.queries[0] ?? "");
  };

  return {
    open,
    showEffect: (text) => {
      effect.textContent = text;
    },
  };
}

function queryButton(query: string, onClick: () => void): HTMLElement {
  return button(`word-query:${query}`, { className: "word-panel-other", text: query }, onClick);
}

function groupOf({ title, isQuiet, words }: WordGroup, onPick: (word: string) => void): HTMLElement {
  return el("section", { className: "word-panel-group", attrs: { "aria-label": title } }, [
    ...(isQuiet ? [] : [el("h3", { className: "word-panel-group-title", text: title })]),
    ...words.map((word) => wordButton(word, () => onPick(word.text))),
  ]);
}

function wordButton({ text, label, hint }: WordChoice, onClick: () => void): HTMLElement {
  const node = button(`word:${text}`, { className: "word-panel-word", text, attrs: hint ? { title: hint } : {} }, onClick);
  if (label) {
    node.append(" ", el("small", { className: "word-panel-label", text: label }));
  }
  return node;
}

function noteOf(text: string): HTMLElement {
  return el("p", { className: "word-panel-note", text, attrs: { role: "status" } });
}
