// @vitest-environment happy-dom
import { undo } from "@codemirror/commands";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { mountEditor } from "../markdown/editor.testkit";
import { DEFAULT_SETTINGS } from "../settings";
import { bindTextPanel } from "../textPanel";
import { createWordPanel } from "../wordPanel";
import { bindSynonyms } from "./synonymPanel";
import { findSynonyms } from "./thesaurus";

beforeAll(() => Promise.all([findSynonyms("Haus", "de", false), findSynonyms("house", "en", false)]));
afterEach(() => document.body.replaceChildren());

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Opens the synonyms for the word at `caret`. */
async function mountSynonyms(text: string, caret = text.length, prepare: (editor: ReturnType<typeof mountEditor>["editor"]) => void = () => {}) {
  const { editor, view } = mountEditor();
  editor.setPath("rede.md");
  editor.setDocument(text, 1, true);
  editor.setCaretOffset(caret);
  prepare(editor);
  const typed = vi.fn();
  editor.onWordsTyped(typed);
  const root = document.createElement("section");
  root.hidden = true;
  document.body.append(root);
  const settings = { ...DEFAULT_SETTINGS };
  const help = bindSynonyms(editor, createWordPanel(bindTextPanel(root, () => {}), "Synonyme"), { get: () => settings }, findSynonyms);
  help.open();
  await settle();
  const input = root.querySelector("input")!;
  const look = async (query: string) => {
    input.value = query;
    input.dispatchEvent(new Event("input"));
    await settle();
  };
  const note = () => root.querySelector(".word-panel-results .word-panel-note")?.textContent;
  const buttons = () => [...root.querySelectorAll<HTMLElement>(".word-panel-word")];
  const pick = (word: string) => buttons().find((button) => button.firstChild!.textContent === word)!.click();
  return { editor, view, root, typed, settings, help, input, look, note, buttons, pick };
}

it("replaces the word at the caret without its note, and takes that back in one step", async () => {
  const { editor, view, root, typed, input, note, pick, buttons } = await mountSynonyms("Mein Haus steht", 7);
  expect([input.value, note()]).toEqual(["Haus", undefined]);
  expect(buttons().map(({ textContent }) => textContent)).toContain("Hütte ugs.");
  pick("Hütte");
  expect([root.hidden, editor.getDocument(), editor.getCaretOffset()]).toEqual([true, "Mein Hütte steht", 10]);
  expect(typed).not.toHaveBeenCalled();
  undo(view);
  expect(editor.getDocument()).toBe("Mein Haus steht");
});

it("tells the base form of an inflected word", async () => {
  const { root, note } = await mountSynonyms("Die Häuser");
  expect(note()).toBe("Gesucht unter „Haus“");
  expect(root.querySelector("h3")).toBeNull();
  expect(root.querySelector(".word-panel-group")!.getAttribute("aria-label")).toBe("Haus, Bedeutung 1");
});

it("heads the meanings with their word if there are several", async () => {
  const { root, note } = await mountSynonyms("Die Weine");
  expect(note()).toBe("Gesucht unter „Wein“ und „weinen“");
  expect([...root.querySelectorAll("h3")].map(({ textContent }) => textContent)).toEqual(["Wein", "weinen"]);
});

it.each([
  ["Schön ist es", 2, "Hübsch ist es"],
  ["Es ist schön", 12, "Es ist hübsch"],
  ["Ja. **Schön** ist es", 8, "Ja. **Hübsch** ist es"],
  ["schön ist es", 2, "hübsch ist es"],
  ["1) Schön ist es", 5, "1) Hübsch ist es"],
  ["- [x] Schön ist es", 8, "- [x] Hübsch ist es"],
])("fits the case into %j", async (text, caret, expected) => {
  const { editor, pick } = await mountSynonyms(text, caret);
  pick("hübsch");
  expect(editor.getDocument()).toBe(expected);
});

it.each([
  ["Alles ist gut", 3, "Gesucht unter „alles“ und „All“"],
  ["Ja. Alles ist gut", 7, "Gesucht unter „alles“ und „All“"],
  ["Im Allen und Alles", 18, "Gesucht unter „All“ und „alles“"],
  ["Haus und Hof", 2, undefined],
])("takes the capital at the start of a sentence for no sign of a noun in %j", async (text, caret, expected) => {
  const { note } = await mountSynonyms(text, caret);
  expect(note()).toBe(expected);
});

it("trusts a capital that was typed into the field", async () => {
  const { look, note } = await mountSynonyms("Haus und Hof", 2);
  await look("Alles");
  expect(note()).toBe("Gesucht unter „All“ und „alles“");
});

it("starts empty without a word at the caret and then writes to it", async () => {
  const { editor, input, note, buttons, look, pick } = await mountSynonyms("Es ist ");
  expect([input.value, note(), buttons()]).toEqual(["", undefined, []]);
  await look("schön");
  pick("hübsch");
  expect(editor.getDocument()).toBe("Es ist hübsch");
});

it("replaces a selected phrase", async () => {
  const { editor, input, pick } = await mountSynonyms("Wir wollen zu Fuß gehen.", 0, (editor) => editor.select(11, 23));
  expect(input.value).toBe("zu Fuß gehen");
  pick("laufen");
  expect(editor.getDocument()).toBe("Wir wollen laufen.");
});

it("says so when nothing is found", async () => {
  const { note, buttons } = await mountSynonyms("Xyzzyq");
  expect([note(), buttons()]).toEqual(["Keine Synonyme gefunden", []]);
});

it("replaces the word while drafting and follows it while the writer goes on", async () => {
  const { editor, view, pick } = await mountSynonyms("Mein Haus", 9, (editor) => editor.setDrafting(true));
  view.dispatch({ changes: { from: 9, insert: " steht" }, userEvent: "input.type" });
  pick("Heim");
  expect(editor.getDocument()).toBe("Mein Heim steht");
});

it("offers crude words only with the setting, from the next search on", async () => {
  const { settings, look, buttons } = await mountSynonyms("Hintern");
  const words = () => buttons().map((button) => button.firstChild!.textContent);
  expect(words()).not.toContain("Arsch");
  settings.crudeWords = true;
  await look("Hintern");
  expect(words()).toContain("Arsch");
});

it("closes when reading begins", async () => {
  const { editor, root } = await mountSynonyms("Haus");
  editor.setReading(true);
  expect(root.hidden).toBe(true);
});
