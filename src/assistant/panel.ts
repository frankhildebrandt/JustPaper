import { button, el } from "../dom";
import { panelTitle, type TextPanel } from "../textPanel";
import type { Claim, Source, Suggestions, Verdict } from "./answers";

type PanelAction = { text: string; run: () => void };

export type NoticeOptions = {
  title: string;
  text: string;
  actions?: PanelAction[];
};

/** How to show the versions, and what else to offer below them. */
export type SuggestionView = { textOf?: (text: string) => HTMLElement; actions?: readonly PanelAction[] };

export type AssistantPanel = {
  /** Shows that the assistant works on something. Closing the panel or showing other work calls `cancel`. */
  showBusy: (title: string, cancel: () => void) => void;
  showNotice: (options: NoticeOptions) => void;
  /** Asks for details before a request. */
  showForm: (title: string, form: HTMLFormElement) => void;
  showSuggestions: (result: Suggestions, onPick: (index: number) => void, onReject: () => void, view?: SuggestionView) => void;
  showClaims: (claims: readonly Claim[], onOpen: (source: Source) => void, onCite: (source: Source, claim: Claim) => void) => void;
  /** Runs `listener` whenever the panel closes or another helper takes its place. */
  onLeave: (listener: () => void) => void;
  close: () => void;
};

const VERDICTS: Record<Verdict, string> = {
  supported: "Belegt",
  contradicted: "Widersprochen",
  unclear: "Unklar",
};

/** Shows what the assistant does and finds in the panel below the text. */
export function bindAssistantPanel(panel: TextPanel): AssistantPanel {
  let cancelWork: (() => void) | undefined;
  let leave = (): void => undefined;

  const area = panel.area("Lektorat", () => {
    cancelWork?.();
    cancelWork = undefined;
    leave();
  });

  const show = (title: string, body: readonly Node[], actions: readonly PanelAction[] = []): void => {
    cancelWork = undefined;
    area.show(
      [panelTitle(title)],
      [
        el("div", { className: "assistant-body", attrs: { "aria-live": "polite" } }, [
          ...body,
          ...(actions.length === 0 ? [] : [actionRow(actions)]),
        ]),
      ],
    );
  };

  return {
    showBusy: (title, cancel) => {
      cancelWork?.();
      show(title, [el("div", { className: "assistant-progress", attrs: { role: "progressbar", "aria-label": title } })], [
        { text: "Abbrechen", run: area.close },
      ]);
      cancelWork = cancel;
    },
    showNotice: ({ title, text, actions }) => {
      show(title, [paragraph(text)], actions);
    },
    showForm: (title, form) => show(title, [form]),
    showSuggestions: ({ note, suggestions }, onPick, onReject, { textOf = plainText, actions = [] } = {}) => {
      show(
        "Vorschläge",
        [
          paragraph(note),
          ...suggestions.map(({ text, reason }, index) =>
            card([
              textOf(text.trim()),
              el("p", { className: "assistant-detail", text: reason }),
              actionRow([{ text: "Übernehmen", run: () => onPick(index) }]),
            ]),
          ),
        ],
        [...(suggestions.length === 0 ? [] : [{ text: "Klingt nicht nach mir", run: onReject }]), ...actions],
      );
    },
    showClaims: (claims, onOpen, onCite) => {
      show("Fakten und Quellen", [
        ...claims.map((claim) =>
          card([
            el("span", { className: `assistant-verdict is-${claim.verdict}`, text: VERDICTS[claim.verdict] }),
            plainText(claim.claim),
            el("p", { className: "assistant-detail", text: claim.explanation }),
            ...claim.sources.map((source) => sourceRow(source, onOpen, () => onCite(source, claim))),
          ]),
        ),
        paragraph("Die KI kann sich irren. Lies die Quelle nach, bevor du dich auf sie verlässt."),
      ]);
    },
    onLeave: (listener) => {
      leave = listener;
    },
    close: area.close,
  };
}

function plainText(text: string): HTMLElement {
  return el("blockquote", { className: "assistant-text", text });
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

function sourceRow(source: Source, onOpen: (source: Source) => void, onCite: () => void): HTMLElement {
  const link = button("assistant-source", { className: "assistant-link", text: source.title, attrs: { title: source.url } }, () => onOpen(source));
  return el("div", { className: "assistant-source" }, [
    link,
    el("span", { className: "assistant-detail", text: new URL(source.url).host }),
    el("q", { className: "assistant-quote", text: source.quote }),
    actionRow([{ text: "Als Fußnote", run: onCite }]),
  ]);
}
