import { button, el } from "../dom";
import type { Claim, Source, Suggestions, Verdict } from "./answers";

type PanelAction = { text: string; run: () => void };

type NoticeOptions = {
  title: string;
  text: string;
  actions?: PanelAction[];
};

export type AssistantPanel = {
  /** Shows that the assistant works on something. Closing the panel calls `cancel`. */
  showBusy: (title: string, cancel: () => void) => void;
  showNotice: (options: NoticeOptions) => void;
  showSuggestions: (result: Suggestions, onPick: (index: number) => void, onReject: () => void) => void;
  showClaims: (claims: readonly Claim[], onOpen: (source: Source) => void, onCite: (source: Source) => void) => void;
  close: () => void;
};

const VERDICTS: Record<Verdict, string> = {
  supported: "Belegt",
  contradicted: "Widersprochen",
  unclear: "Unklar",
};

/**
 * Shows the assistant below the text instead of over it. The panel takes the
 * focus when it opens and passes it on to new content only while it still has
 * it, so it never interrupts someone who went back to writing. Escape closes it.
 */
export function bindAssistantPanel(root: HTMLElement, onClose: () => void): AssistantPanel {
  let cancelWork: (() => void) | undefined;

  const close = (): void => {
    if (root.hidden) {
      return;
    }
    cancelWork?.();
    cancelWork = undefined;
    root.hidden = true;
    root.replaceChildren();
    onClose();
  };

  const show = (title: string, body: readonly Node[], actions: readonly PanelAction[] = []): void => {
    cancelWork = undefined;
    const takesFocus = root.hidden || root.contains(document.activeElement);
    root.hidden = false;
    root.replaceChildren(
      el("header", { className: "assistant-header" }, [
        el("h2", { className: "assistant-title", text: title }),
        button("assistant-close", { className: "assistant-close", text: "✕", attrs: { "aria-label": "Schließen" } }, close),
      ]),
      el("div", { className: "assistant-body", attrs: { "aria-live": "polite" } }, [
        ...body,
        ...(actions.length === 0 ? [] : [actionRow(actions)]),
      ]),
    );
    if (takesFocus) {
      (root.querySelector<HTMLElement>(".assistant-body button") ?? root).focus();
    }
  };

  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  });

  return {
    showBusy: (title, cancel) => {
      show(title, [el("div", { className: "assistant-progress", attrs: { role: "progressbar", "aria-label": title } })], [
        { text: "Abbrechen", run: close },
      ]);
      cancelWork = cancel;
    },
    showNotice: ({ title, text, actions }) => {
      show(title, [paragraph(text)], actions);
    },
    showSuggestions: ({ note, suggestions }, onPick, onReject) => {
      show(
        "Vorschläge",
        [
          paragraph(note),
          ...suggestions.map(({ text, reason }, index) =>
            card([
              el("blockquote", { className: "assistant-text", text }),
              el("p", { className: "assistant-detail", text: reason }),
              actionRow([{ text: "Übernehmen", run: () => onPick(index) }]),
            ]),
          ),
        ],
        suggestions.length === 0 ? [] : [{ text: "Klingt nicht nach mir", run: onReject }],
      );
    },
    showClaims: (claims, onOpen, onCite) => {
      show("Fakten und Quellen", [
        ...claims.map((claim) =>
          card([
            el("span", { className: `assistant-verdict is-${claim.verdict}`, text: VERDICTS[claim.verdict] }),
            el("blockquote", { className: "assistant-text", text: claim.claim }),
            el("p", { className: "assistant-detail", text: claim.explanation }),
            ...claim.sources.map((source) => sourceRow(source, onOpen, onCite)),
          ]),
        ),
        paragraph("Die KI kann sich irren. Lies die Quelle nach, bevor du dich auf sie verlässt."),
      ]);
    },
    close,
  };
}

function paragraph(text: string): HTMLElement {
  return el("p", { className: "assistant-note", text });
}

function card(children: readonly Node[]): HTMLElement {
  return el("article", { className: "assistant-card" }, children);
}

function actionRow(actions: readonly PanelAction[]): HTMLElement {
  return el(
    "div",
    { className: "assistant-actions" },
    actions.map(({ text, run }) => button(`assistant:${text}`, { className: "assistant-button", text }, run)),
  );
}

function sourceRow(source: Source, onOpen: (source: Source) => void, onCite: (source: Source) => void): HTMLElement {
  const link = button("assistant-source", { className: "assistant-link", text: source.title, attrs: { title: source.url } }, () => onOpen(source));
  return el("div", { className: "assistant-source" }, [
    link,
    el("span", { className: "assistant-detail", text: new URL(source.url).host }),
    el("q", { className: "assistant-quote", text: source.quote }),
    actionRow([{ text: "Als Fußnote", run: () => onCite(source) }]),
  ]);
}
