// @vitest-environment happy-dom
import { undo } from "@codemirror/commands";
import { afterEach, expect, it, vi } from "vitest";
import { mountEditor } from "../markdown/editor.testkit";
import { DEFAULT_SETTINGS, type AssistantMode } from "../settings";
import { bindTextPanel } from "../textPanel";
import { createAssistant } from "./assistant";
import type { AssistantPort, AssistantRequest } from "./assistantPort";
import { bindAssistantPanel } from "./panel";

afterEach(() => document.body.replaceChildren());

/** Opens `marked` with the caret at the "|"; the AI answers with `texts`. */
function mount(marked: string, texts: string[], { path = "rede.md", mode = "subscription" as AssistantMode } = {}) {
  const { editor, view } = mountEditor();
  editor.setPath(path);
  editor.setDocument(marked.replace("|", ""), 1, true);
  editor.setCaretOffset(marked.indexOf("|"));
  const typed = vi.fn();
  editor.onWordsTyped(typed);
  const root = document.createElement("section");
  root.hidden = true;
  document.body.append(root);
  let style = "# Mein Stil\n";
  const suggestions = texts.map((text) => ({ text, reason: "Anders." }));
  const ask = vi.fn(async (_access: string, _request: AssistantRequest) => ({
    text: JSON.stringify({ note: "Es geht nach vorn.", suggestions }),
    found: [],
  }));
  const port = { ask, cancel: vi.fn(), readStyle: async () => style, readInstruction: async () => "", writeStyle: async (text: string) => void (style = text) };
  const openSettings = vi.fn();
  const { continueText } = createAssistant({
    editor,
    panel: bindAssistantPanel(bindTextPanel(root, () => undefined)),
    port: port as unknown as AssistantPort,
    settings: { get: () => ({ ...DEFAULT_SETTINGS, assistant: mode }), update: () => undefined },
    findRhymes: async () => [],
    openSettings,
    openUrl: () => undefined,
  });
  const press = (text: string, index = 0) =>
    [...root.querySelectorAll("button")].filter((node) => node.textContent === text)[index].click();
  return { editor, view, typed, root, ask, openSettings, continueText, press, style: () => style };
}

it("sends the text around the end of the selection and leaves the selection alone", async () => {
  const { editor, ask, continueText } = mount("Eins.\n\nZwei|\n\nDrei.", ["weiter."]);
  editor.select(7, 9);
  await continueText();
  const [, { prompt, web }] = ask.mock.calls[0];
  expect(prompt).toContain("<manuscript>\nEins.\n\nZw<cursor/>ei\n\nDrei.\n</manuscript>");
  expect(prompt).toContain("# Mein Stil");
  expect(web).toBe(false);
  expect(editor.getSelection()).toEqual({ from: 7, to: 9 });
});

it("puts the picked continuation at the caret in one undo step and outside the daily goal", async () => {
  const { editor, view, typed, root, continueText, press, style } = mount("Wir gehen|\n\nEnde.", ["heim.", "nach vorn."]);
  await continueText();
  expect(root.textContent).toContain("Es geht nach vorn.");
  expect(editor.getDocument()).toBe("Wir gehen\n\nEnde.");
  press("Übernehmen", 1);
  expect(editor.getDocument()).toBe("Wir gehen nach vorn.\n\nEnde.");
  expect(editor.getSelection()).toEqual({ from: 20, to: 20 });
  expect(root.hidden).toBe(true);
  await vi.waitFor(() => expect(style()).toContain("- Übernommen: „Wir gehen“ weiter mit „nach vorn.“"));
  undo(view);
  expect(editor.getDocument()).toBe("Wir gehen\n\nEnde.");
  expect(typed).not.toHaveBeenCalled();
});

it.each([
  ["song.md", "Die Stadt schläft\nich bin wach|\n\n**Hook**", "\nund mein *Herz* macht Krach", "Die Stadt schläft\nich bin wach\nund mein *Herz* macht Krach\n\n**Hook**"],
  ["song.typ", "= Titel|\n#emph[Ende]", "\n\nEin _neuer_ Anfang.", "= Titel\n\nEin _neuer_ Anfang.\n\n#emph[Ende]"],
])("starts a new line or paragraph in %s", async (path, marked, text, expected) => {
  const { editor, continueText, press } = mount(marked, [text], { path });
  await continueText();
  press("Übernehmen");
  expect(editor.getDocument()).toBe(expected);
});

it("notes rejected continuations", async () => {
  const { editor, continueText, press, style } = mount("Wir gehen|", ["heim.", "\n\nPause."]);
  await continueText();
  press("Klingt nicht nach mir");
  await vi.waitFor(() => expect(style()).toContain("- Abgelehnt: „Wir gehen“ weiter mit „Pause.“"));
  expect(style()).toContain("- Abgelehnt: „Wir gehen“ weiter mit „heim.“");
  expect(editor.getDocument()).toBe("Wir gehen");
});

it("finds the place again when the writer goes on in front of it and behind it", async () => {
  const { editor, view, continueText, press } = mount("Eins.\n\nZwei|\n\nDrei.", ["weiter."]);
  await continueText();
  view.dispatch({ changes: { from: 0, insert: "Null. " }, userEvent: "input.type" });
  view.dispatch({ changes: { from: view.state.doc.length, insert: " Vier." }, userEvent: "input.type" });
  press("Übernehmen");
  expect(editor.getDocument()).toBe("Null. Eins.\n\nZwei weiter.\n\nDrei. Vier.");
});

it.each([
  ["goes on there", { from: 11, insert: " und" }],
  ["starts a line there", { from: 11, insert: "\n" }],
  ["deletes the last letter", { from: 10, to: 11 }],
  ["deletes the line", { from: 6, to: 12 }],
])("changes nothing once the writer %s", async (_what, changes) => {
  const { editor, view, root, continueText, press, style } = mount("Eins.\n\nZwei|\n\nDrei.", ["weiter."]);
  await continueText();
  view.dispatch({ changes, userEvent: "input.type" });
  const written = editor.getDocument();
  press("Übernehmen");
  expect(editor.getDocument()).toBe(written);
  expect(root.textContent).toContain("Die Stelle hat sich inzwischen verändert.");
  expect(style()).toBe("# Mein Stil\n");
});

it("asks nothing while there is no text in front of the caret", async () => {
  const { root, ask, continueText } = mount("\n |\nEnde.", ["weiter."]);
  await continueText();
  expect(ask).not.toHaveBeenCalled();
  expect(root.textContent).toContain("Vor dem Cursor steht noch nichts.");
});

it("changes nothing in reading mode", async () => {
  const { editor, root, continueText, press } = mount("Wir gehen|", ["heim."]);
  editor.setReading(true);
  await continueText();
  press("Übernehmen");
  expect(editor.getDocument()).toBe("Wir gehen");
  expect(root.textContent).toContain("Im Lesemodus");
});

it("opens the settings while the AI is off", async () => {
  const { ask, openSettings, continueText } = mount("Wir gehen|", ["heim."], { mode: "off" });
  await continueText();
  expect(ask).not.toHaveBeenCalled();
  expect(openSettings).toHaveBeenCalledOnce();
});
