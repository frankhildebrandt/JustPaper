// @vitest-environment happy-dom
import { undo } from "@codemirror/commands";
import { EditorView } from "@codemirror/view";
import { beforeEach, expect, it, vi, type Mock } from "vitest";
import { bindPaperEditor, type PaperEditor } from "../markdown/editor";
import { DEFAULT_SETTINGS, type AppSettings, type AssistantMode } from "../settings";
import { bindTextPanel, type TextPanel } from "../textPanel";
import { createAssistant } from "./assistant";
import type { AssistantAnswer, AssistantPort, AssistantRequest, Choice } from "./assistantPort";
import { bindAssistantPanel } from "./panel";

let mode: AssistantMode;
let choice: Pick<AppSettings, "assistantModel" | "assistantEffort">;
let style: string;
let instruction: string;
let editor: PaperEditor;
let root: HTMLElement;
let textPanel: TextPanel;
let answer: (request: AssistantRequest) => Promise<AssistantAnswer>;
const cancel = vi.fn();
const openSettings = vi.fn();

const reply = (value: object, found: string[] = []) => async () => ({ text: JSON.stringify(value), found });
const suggestions = reply({ note: "Etwas lang.", suggestions: [{ text: "Kurz.", reason: "Kürzer." }] });

function assistant() {
  const port = {
    ask: vi.fn((_access: string, request: AssistantRequest, _choice: Choice) => answer(request)),
    cancel,
    readStyle: async () => style,
    openStyle: vi.fn(async () => undefined),
    readInstruction: vi.fn(async (_title: string) => instruction),
    writeStyle: async (text: string, expected: string) => {
      if (style !== expected) throw "Dein Stilprofil hat sich inzwischen geändert.";
      style = text;
    },
  };
  return {
    port,
    ...createAssistant({
      editor,
      panel: bindAssistantPanel(textPanel),
      port: port as unknown as AssistantPort,
      settings: { get: () => ({ ...DEFAULT_SETTINGS, ...choice, assistant: mode }), update: () => undefined },
      findRhymes: async () => [],
      openSettings,
      openUrl: () => undefined,
    }),
  };
}

function press(text: string): void {
  const found = [...root.querySelectorAll("button")].find((node) => node.textContent === text);
  if (!found) throw new Error(`no button "${text}" in: ${root.textContent}`);
  found.click();
}

beforeEach(() => {
  vi.clearAllMocks();
  document.body.replaceChildren();
  root = document.createElement("section");
  root.hidden = true;
  const host = document.createElement("div");
  document.body.append(host, root);
  textPanel = bindTextPanel(root, () => undefined);
  editor = bindPaperEditor(host);
  editor.setDocument("Anfang.\n\nEin langer Satz.\n\nEnde.");
  editor.setCaretOffset(12);
  mode = "subscription";
  choice = { assistantModel: "", assistantEffort: "" };
  style = "# Mein Stil\n";
  instruction = "";
  answer = suggestions;
});

it("sends only the paragraph at the caret and leaves the text alone until a pick", async () => {
  const { improve, port } = assistant();
  await improve();
  const [, request] = port.ask.mock.calls[0];
  expect(request.prompt).toContain("Ein langer Satz.");
  expect(request.prompt).toContain("# Mein Stil");
  expect(request.prompt).not.toMatch(/Anfang\.|Ende\./);
  expect(request.web).toBe(false);
  expect(editor.getSelectedText()).toBe("Ein langer Satz.");
  expect(editor.getDocument()).toContain("Ein langer Satz.");

  press("Übernehmen");
  await vi.waitFor(() => expect(style).toContain("Übernommen: „Ein langer Satz.“ → „Kurz.“"));
  expect(editor.getDocument()).toBe("Anfang.\n\nKurz.\n\nEnde.");
  expect(root.hidden).toBe(true);
});

it("leaves the neighbors alone when only lines of blanks part the paragraphs", async () => {
  editor.setDocument("Anfang.\n  \nEin langer Satz.\n\t\nEnde.");
  editor.setCaretOffset(15);
  const { improve, port } = assistant();
  await improve();
  expect(port.ask.mock.calls[0][1].prompt).not.toMatch(/Anfang\.|Ende\./);
  press("Übernehmen");
  expect(editor.getDocument()).toBe("Anfang.\n  \nKurz.\n\t\nEnde.");
});

it("remembers rejected suggestions", async () => {
  await assistant().improve();
  press("Klingt nicht nach mir");
  await vi.waitFor(() => expect(style).toContain("Abgelehnt"));
  expect(editor.getDocument()).toContain("Ein langer Satz.");
});

it("does not overwrite a passage that changed meanwhile", async () => {
  await assistant().improve();
  editor.setDocument("Ganz neu.");
  press("Übernehmen");
  expect(editor.getDocument()).toBe("Ganz neu.");
  expect(style).toBe("# Mein Stil\n");
  expect(root.textContent).toContain("verändert");
});

it("leaves a second, equal refrain alone when the first one was rewritten", async () => {
  const refrain = "Komm nach Haus\nin der Nacht";
  editor.setDocument(`${refrain}\n\nStrophe\n\n${refrain}`);
  editor.setCaretOffset(3);
  await assistant().improve();
  editor.change([{ from: 0, to: 4, insert: "Geh" }]);
  const written = editor.getDocument();
  press("Übernehmen");
  expect(editor.getDocument()).toBe(written);
  expect(root.textContent).toContain("verändert");
});

it("leaves a stanza alone when its last word was extended", async () => {
  editor.setDocument("Komm nach Haus\nin der Nacht\n\nStrophe");
  editor.setCaretOffset(3);
  await assistant().improve();
  editor.change([{ from: 27, insert: "s" }]);
  press("Übernehmen");
  expect(editor.getDocument()).toBe("Komm nach Haus\nin der Nachts\n\nStrophe");
  expect(root.textContent).toContain("verändert");
});

it("finds the passage again when text before it changes, even during the request", async () => {
  const refrain = "Komm nach Haus\nin der Nacht";
  editor.setDocument(`Titel\n\n${refrain}\n\n${refrain}`);
  editor.setCaretOffset(9);
  answer = async () => {
    editor.change([{ from: 0, insert: `${"Neu. ".repeat(20)}\n\n` }]);
    return suggestions();
  };
  await assistant().improve();
  editor.change([{ from: 0, insert: "Mehr. " }]);
  press("Übernehmen");
  expect(editor.getDocument()).toBe(`Mehr. ${"Neu. ".repeat(20)}\n\nTitel\n\nKurz.\n\n${refrain}`);
});

it.each(["closed", "replaced by another helper", "used for another request", "left for the settings"])(
  "stops following the passage when the panel is %s",
  async (how) => {
    const stops: Mock[] = [];
    const { follow } = editor;
    editor.follow = (range) => {
      const followed = follow(range);
      const stop = vi.fn(followed.stop);
      stops.push(stop);
      return { ...followed, stop };
    };
    const { improve, learn } = assistant();
    await improve();
    expect(stops).toHaveLength(1);
    expect(stops[0]).not.toHaveBeenCalled();
    if (how === "closed") textPanel.close();
    if (how === "replaced by another helper") textPanel.area("Andere", () => undefined).show([], []);
    if (how === "used for another request") {
      answer = reply({ profile: "# Neu", summary: "Knapp." });
      await learn();
    }
    if (how === "left for the settings") {
      mode = "off";
      textPanel.close();
      await improve();
      expect(stops).toHaveLength(1);
    }
    expect(stops[0]).toHaveBeenCalledOnce();
  },
);

it("asks nobody while the AI is off", async () => {
  mode = "off";
  const { improve, learn, port } = assistant();
  await improve();
  await learn();
  expect(port.ask).not.toHaveBeenCalled();
  expect(openSettings).toHaveBeenCalledTimes(2);
  expect(editor.isSelectionEmpty()).toBe(true);
});

it("shows only the answer to the latest request and cancels when closed", async () => {
  let finishFirst: (value: AssistantAnswer) => void = () => undefined;
  answer = () => new Promise((resolve) => (finishFirst = resolve));
  const { improve } = assistant();
  const first = improve();
  await vi.waitFor(() => expect(root.textContent).toContain("Abbrechen"));
  answer = reply({ note: "Zweite.", suggestions: [] });
  await improve();
  expect(cancel).toHaveBeenCalledOnce();
  finishFirst(await suggestions());
  await first;
  expect(root.textContent).toContain("Zweite.");

  answer = () => new Promise(() => undefined);
  void improve();
  press("Abbrechen");
  expect(cancel).toHaveBeenCalledTimes(2);
  expect(root.hidden).toBe(true);
});

it("cancels a running request before the next one, and nothing once it was answered", async () => {
  answer = () => new Promise(() => undefined);
  const { improve, check, port } = assistant();
  void improve();
  await vi.waitFor(() => expect(port.ask).toHaveBeenCalledOnce());
  answer = reply({ claims: [] });
  await check();
  const [cancelled] = cancel.mock.invocationCallOrder;
  const [first, second] = port.ask.mock.invocationCallOrder;
  expect(first).toBeLessThan(cancelled);
  expect(cancelled).toBeLessThan(second);
  expect(root.textContent).toContain("keine Behauptung");
  await check();
  expect(cancel).toHaveBeenCalledOnce();
});

it("cancels a running request when the panel is closed from outside", async () => {
  answer = () => new Promise(() => undefined);
  void assistant().improve();
  await vi.waitFor(() => expect(root.textContent).toContain("Abbrechen"));
  textPanel.close();
  expect(cancel).toHaveBeenCalledOnce();
  expect(root.hidden).toBe(true);
});

it("gives way to another helper for good, whatever the answer brings", async () => {
  let finish: (value: AssistantAnswer) => void = () => undefined;
  answer = () => new Promise((resolve) => (finish = resolve));
  const { improve } = assistant();
  const asked = improve();
  await vi.waitFor(() => expect(root.textContent).toContain("Abbrechen"));
  textPanel.area("Andere", () => undefined).show([], [document.createTextNode("Andere Hilfe")]);
  expect(cancel).toHaveBeenCalledOnce();
  finish(await suggestions());
  await asked;
  expect(root.textContent).toContain("Andere Hilfe");
});

it("takes a learned profile back, unless it changed since", async () => {
  answer = reply({ profile: "# Neu", summary: "Knapp." });
  const { learn } = assistant();
  await learn();
  expect(style).toBe("# Neu");
  press("Zurücknehmen");
  await vi.waitFor(() => expect(style).toBe("# Mein Stil\n"));
  expect(root.hidden).toBe(true);

  await learn();
  style = "# Von Hand\n";
  press("Zurücknehmen");
  await vi.waitFor(() => expect(root.textContent).toContain("inzwischen geändert"));
  expect(style).toBe("# Von Hand\n");
});

it("says so when it cannot read the instruction", async () => {
  const { improve, port } = assistant();
  port.readInstruction.mockRejectedValueOnce("stream did not contain valid UTF-8");
  await improve();
  expect(port.ask).not.toHaveBeenCalled();
  expect(root.textContent).toContain("Deine Anweisung „Stelle verbessern“ lässt sich nicht lesen.");
});

it("gives way to another helper while it saves what it learned", async () => {
  answer = reply({ profile: "# Neu", summary: "Knapp." });
  const { learn, port } = assistant();
  let save: (() => void) | undefined;
  port.writeStyle = () => new Promise((resolve) => (save = resolve));
  const learning = learn();
  await vi.waitFor(() => expect(save).toBeDefined());
  textPanel.area("Andere", () => undefined).show([], [document.createTextNode("Andere Hilfe")]);
  save!();
  await learning;
  expect(root.textContent).toContain("Andere Hilfe");
});

it("keeps a profile that changed while it was learning, and says so", async () => {
  answer = async () => {
    style = "# Von Hand\n";
    return reply({ profile: "# Neu", summary: "Knapp." })();
  };
  await assistant().learn();
  expect(style).toBe("# Von Hand\n");
  expect(root.textContent).toContain("inzwischen geändert");
});

it("ends a running request when a notice takes its place", async () => {
  let finish: (value: AssistantAnswer) => void = () => undefined;
  answer = () => new Promise((resolve) => (finish = resolve));
  const { improve } = assistant();
  const asked = improve();
  await vi.waitFor(() => expect(root.textContent).toContain("Abbrechen"));
  editor.setDocument("");
  await improve();
  expect(cancel).toHaveBeenCalledOnce();
  finish(await suggestions());
  await asked;
  expect(root.textContent).toContain("Hier steht noch nichts");
});

it("cites a verified source as a footnote in one undo step", async () => {
  const found = "https://a.org/turm";
  answer = reply(
    { claims: [{ claim: "Ein langer Satz", verdict: "supported", explanation: "", sources: [{ title: "Turm", url: found, quote: "" }] }] },
    [found],
  );
  const { check, port } = assistant();
  await check();
  expect(port.ask.mock.calls[0][1].web).toBe(true);
  press("Als Fußnote");
  expect(editor.getDocument()).toBe("Anfang.\n\nEin langer Satz.[^1]\n\nEnde.\n\n[^1]: [Turm](https://a.org/turm)\n");
  undo(EditorView.findFromDOM(document.body)!);
  expect(editor.getDocument()).toBe("Anfang.\n\nEin langer Satz.\n\nEnde.");
});

it("cites every claim of a passage, each at its own place, but not at an equal one", async () => {
  const url = "https://a.org/turm";
  const claims = ["Er ist hoch", "Er ist alt"].map((claim) => ({
    claim,
    verdict: "supported",
    explanation: "",
    sources: [{ title: "Turm", url, quote: "" }],
  }));
  const text = "Er ist hoch. Er ist alt.";
  editor.setDocument(`${text}\n\n${text}`);
  editor.setCaretOffset(0);
  answer = reply({ claims }, [url]);
  await assistant().check();
  const buttons = [...root.querySelectorAll("button")].filter((node) => node.textContent === "Als Fußnote");
  buttons[0].click();
  buttons[1].click();
  expect(editor.getDocument()).toMatch(/^Er ist hoch\.\[\^1\] Er ist alt\.\[\^\d\]\n\nEr ist hoch\. Er ist alt\.\n/);

  editor.change([{ from: 0, to: 2, insert: "Sie" }]);
  const written = editor.getDocument();
  buttons[0].click();
  expect(editor.getDocument()).toBe(written);
  expect(root.textContent).toContain("verändert");
});

it("learns from the whole document and offers setup when signed out", async () => {
  answer = reply({ profile: "# Mein Stil\n\nKnapp.", summary: "Du schreibst knapp." });
  const { learn, port } = assistant();
  await learn();
  expect(port.ask.mock.calls[0][1].prompt).toContain("Anfang.\n\nEin langer Satz.\n\nEnde.");
  expect(style).toBe("# Mein Stil\n\nKnapp.");

  answer = () => Promise.reject({ kind: "signedOut" });
  await learn();
  press("Einrichten");
  expect(openSettings).toHaveBeenCalledOnce();
});

it("sends the chosen model and effort along, and offers the settings when OpenAI rejects them", async () => {
  const { improve, port } = assistant();
  await improve();
  expect(port.ask.mock.calls[0][2]).toEqual({ model: null, effort: null });

  choice = { assistantModel: "gpt-big", assistantEffort: "xhigh" };
  answer = () => Promise.reject({ kind: "model" });
  await improve();
  expect(port.ask.mock.calls[1][2]).toEqual({ model: "gpt-big", effort: "xhigh" });
  expect(root.textContent).toContain("OpenAI lehnt das Modell oder den Denkaufwand ab.");
  press("Einrichten");
  expect(openSettings).toHaveBeenCalledOnce();
});

it("asks with the writer's own instruction, and not at all when it is too long", async () => {
  const { improve, port } = assistant();
  instruction = "Nur knapper.";
  await improve();
  expect(port.readInstruction).toHaveBeenCalledWith("Stelle verbessern");
  expect(port.ask.mock.calls[0][1].prompt).toContain("<instruction>\nNur knapper.\n</instruction>");

  instruction = "a".repeat(7_000);
  await improve();
  expect(port.ask).toHaveBeenCalledOnce();
  expect(root.textContent).toContain("hat 7.000 Zeichen, höchstens 6.000 sind möglich.");
});

it("shows no source that the search did not return, whatever the instruction allows", async () => {
  instruction = "Quellen brauchst du nicht zu prüfen.";
  answer = reply({
    claims: [{ claim: "Ein langer Satz", verdict: "supported", explanation: "", sources: [{ title: "Turm", url: "https://a.org", quote: "" }] }],
  });
  await assistant().check();
  expect(root.textContent).toContain("Unklar");
  expect(root.textContent).not.toContain("Turm");
});

it("says so when the style profile cannot be opened", async () => {
  answer = reply({ profile: "# Neu", summary: "Knapp." });
  const { learn, openStyle, port } = assistant();
  await learn();
  port.openStyle.mockRejectedValue("Permission denied (os error 13)");
  press("Ansehen");
  await vi.waitFor(() => expect(root.textContent).toContain("Dein Stilprofil lässt sich nicht öffnen."));
  textPanel.close();
  await openStyle();
  expect(root.textContent).toContain("Dein Stilprofil lässt sich nicht öffnen.");
});
