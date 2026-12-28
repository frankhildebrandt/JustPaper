import { recentFileLabels } from "./recentFiles";
import { button, el } from "./dom";

const VISIBLE_RECENTS = 5;

type StartCommand = {
  text: string;
  shortcut: string;
  run: () => void;
};

type StartHintSource = {
  /** Whether an untouched, untitled document is open. */
  isBlank: () => boolean;
  recents: () => string[];
  openRecent: (path: string) => void;
  commands: readonly StartCommand[];
  focusText: () => void;
};

/**
 * Offers recent files and the main commands on an empty sheet. The first
 * typed character removes it; the returned function re-evaluates it. Clicks
 * leave the focus in the text, and a button that had it hands it to the text
 * when it goes.
 */
export function bindStartHint(root: HTMLElement, source: StartHintSource): () => void {
  root.addEventListener("mousedown", (event) => event.preventDefault());

  const render = (): void => {
    root.hidden = !source.isBlank();
    if (root.hidden) {
      root.replaceChildren();
      return;
    }
    const recents = source.recents().slice(0, VISIBLE_RECENTS);
    const labels = recentFileLabels(recents);
    root.replaceChildren(
      list(
        source.commands.map(({ text, shortcut, run }) => row(text, shortcut, run)),
      ),
      ...(recents.length === 0
        ? []
        : [
            el("section", { className: "start-hint-recents" }, [
              el("h2", { className: "start-hint-title", text: "Zuletzt geöffnet" }),
              list(recents.map((path, index) => row(labels[index], "", () => source.openRecent(path), path))),
            ]),
          ]),
    );
  };

  return () => {
    const hadFocus = root.contains(document.activeElement);
    render();
    if (hadFocus) {
      source.focusText();
    }
  };
}

function list(rows: readonly HTMLElement[]): HTMLElement {
  return el("ul", { className: "start-hint-list" }, rows.map((node) => el("li", {}, [node])));
}

/** One line to click; `title` tells what does not fit on it. */
function row(text: string, shortcut: string, run: () => void, title = ""): HTMLElement {
  const node = button(`start:${text}`, { className: "start-hint-row", attrs: { title } }, run);
  node.append(el("span", { text }), el("span", { text: shortcut }));
  return node;
}
