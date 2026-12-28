// @vitest-environment happy-dom
import { redo, undo } from "@codemirror/commands";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { PICKED_SUGGESTION } from "../markdown/draftMode";
import { mountEditor } from "../markdown/editor.testkit";
import { DEFAULT_SETTINGS } from "../settings";
import { bindTextPanel } from "../textPanel";
import { createWordPanel } from "../wordPanel";
import { findRhymes } from "./dictionaries";
import { bindRhymes } from "./rhymePanel";

beforeAll(() => Promise.all([findRhymes(["Nacht"], "de", false), findRhymes(["night"], "en", false)]));
afterEach(() => document.body.replaceChildren());

function mountRhymes(text: string, caret = text.length) {
  const { editor, view } = mountEditor();
  editor.setPath("song.md");
  editor.setDocument(text, 1, true);
  editor.setCaretOffset(caret);
  const typed = vi.fn();
  editor.onWordsTyped(typed);
  const root = document.createElement("section");
  root.hidden = true;
  document.body.append(root);
  const settings = { ...DEFAULT_SETTINGS };
  const { open } = bindRhymes(editor, createWordPanel(bindTextPanel(root, () => {}), "Reime"), { get: () => settings }, findRhymes);
  const input = () => root.querySelector("input")!;
  const texts = (selector: string) => [...root.querySelectorAll(selector)].map((node) => node.textContent);
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  const start = async () => {
    open();
    await settle();
  };
  const look = async (query: string) => {
    input().value = query;
    input().dispatchEvent(new Event("input"));
    await settle();
    return texts(".word-panel-word");
  };
  /** Looks for something `rhyme` is found for, and picks it. */
  const pick = async (rhyme: string, query: string) => {
    if (root.hidden) await start();
    await look(query);
    [...root.querySelectorAll<HTMLElement>(".word-panel-word")].find(({ textContent }) => textContent === rhyme)!.click();
  };
  const effect = () => root.querySelector(".word-panel-effect")!.textContent;
  return { editor, view, typed, root, settings, start, look, pick, input, texts, effect };
}

it("rhymes a new line with the last one and takes the rhyme back in one step", async () => {
  const { editor, view, typed, root, start, pick, input } = mountRhymes("In tiefer Nacht\nmit aller ");
  await start();
  expect(input().value).toBe("Nacht");
  await pick("macht", "Nacht");
  expect(root.hidden).toBe(true);
  expect(editor.getDocument()).toBe("In tiefer Nacht\nmit aller macht");
  expect(editor.getCaretOffset()).toBe(editor.getDocument().length);
  expect(typed).not.toHaveBeenCalled();
  undo(view);
  expect(editor.getDocument()).toBe("In tiefer Nacht\nmit aller ");
});

it("puts the caret behind the rhyme again when it is redone", async () => {
  const { editor, view, pick } = mountRhymes("In tiefer Nacht!", 12);
  await pick("Schlacht", "Nacht");
  undo(view);
  redo(view);
  expect([editor.getDocument(), editor.getCaretOffset()]).toEqual(["In tiefer Schlacht!", 18]);
});

it("keeps the rhyme when only the words typed right behind it are undone", async () => {
  const { editor, view, pick } = mountRhymes("In tiefer Nacht\nmit aller ");
  await pick("macht", "Nacht");
  const caret = editor.getCaretOffset();
  view.dispatch({ changes: { from: caret, insert: "!" }, userEvent: "input.type" });
  undo(view);
  expect(editor.getDocument()).toBe("In tiefer Nacht\nmit aller macht");
});

it.each([false, true])("replaces the word at the caret, drafting: %s", async (drafting) => {
  const { editor, view, typed, pick } = mountRhymes("In tiefer Nacht!", 12);
  editor.setDrafting(drafting);
  await pick("Schlacht", "Nacht");
  expect(editor.getDocument()).toBe("In tiefer Schlacht!");
  expect(editor.getCaretOffset()).toBe(18);
  expect(typed).not.toHaveBeenCalled();
  editor.setDrafting(false);
  undo(view);
  expect(editor.getDocument()).toBe("In tiefer Nacht!");
});

it.each([
  [3, 9, "In Schlacht Nacht"],
  [3, 15, "In Schlacht"],
])("replaces the selected words from %i to %i", async (from, to, expected) => {
  const { editor, view, pick } = mountRhymes("In tiefer Nacht");
  editor.select(from, to);
  await pick("Schlacht", "Nacht");
  expect(editor.getDocument()).toBe(expected);
  undo(view);
  expect(editor.getDocument()).toBe("In tiefer Nacht");
});

it.each([
  ["song.md", "tiefe `x=42` Nacht", "tiefe `x=42` Schlacht"],
  ["song.typ", "tiefe #strong[Nacht]", "tiefe #strong[Nacht] Schlacht"],
])("leaves the markup between selected words alone in %s", async (path, text, expected) => {
  const { editor, pick } = mountRhymes(text);
  editor.setPath(path);
  editor.select(0, text.length);
  await pick("Schlacht", "Nacht");
  expect(editor.getDocument()).toBe(expected);
});

it("groups the rhymes, with those over several syllables first for long words", async () => {
  const { start, texts, look, root } = mountRhymes("auf der Straße\n");
  await start();
  expect(texts("h3")).toEqual(["Rein", "Unrein", "Vokalreime"]);
  expect(texts(".word-panel-word").slice(0, 3)).toEqual(["Maße", "spaße", "Ausmaße"]);
  expect(root.querySelector<HTMLElement>(".word-panel-word")!.title).toBe("2 Silben");
  await look("Lebenslauf");
  expect(texts("h3")[0]).toBe("Mehrsilbig");
  expect(texts(".word-panel-word").slice(0, 13)).toContain("Treppenhaus");
  await look("kalte Nacht");
  expect(texts("h3")).toEqual(["Mehrsilbig", "Rein", "Unrein", "Vokalreime"]);
  expect(texts(".word-panel-word")[0]).toBe("nachgedacht");
  await look("sunshine");
  expect(texts("h3")[0]).toBe("Rein");
});

it("offers crude words only with the setting, from the next search on", async () => {
  const { start, look, settings } = mountRhymes("");
  await start();
  expect(await look("Barsch")).not.toContain("Arsch");
  settings.crudeWords = true;
  expect(await look("Barsch")).toContain("Arsch");
});

it("hears a word with separate accents, and both parts of one with a hyphen", async () => {
  const { start, look } = mountRhymes("");
  await start();
  expect(await look("Mädchen".normalize("NFD"))).toEqual(await look("Mädchen"));
  expect(await look("night-time")).toEqual(await look("night time"));
  expect(await look("night-time")).toContain("crime");
  expect(await look(" ")).toEqual([]);
});

it("marks the picked rhyme as a suggestion", async () => {
  const { view, pick } = mountRhymes("In tiefer Nacht\n");
  const dispatch = vi.spyOn(view, "dispatch");
  await pick("macht", "Nacht");
  expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ userEvent: PICKED_SUGGESTION }));
});

it("follows the word while the writer goes on, even past the same word", async () => {
  const { editor, view, start, pick, effect } = mountRhymes("Nacht um Nacht", 12);
  await start();
  expect(effect()).toBe("ersetzt „Nacht“");
  view.dispatch({ changes: { from: 0, insert: "Und wieder " } });
  view.dispatch({ changes: { from: view.state.doc.length, insert: " im Mai" } });
  expect(effect()).toBe("ersetzt „Nacht“");
  await pick("Schlacht", "Nacht");
  expect(editor.getDocument()).toBe("Und wieder Nacht um Schlacht im Mai");
});

it.each([
  ["longer", { from: 5, insert: "s" }, "Nachts Schlacht"],
  ["part of a compound", { from: 5, insert: "-Zug" }, "Nacht-Zug Schlacht"],
  ["short for more", { from: 5, insert: "’s" }, "Nacht’s Schlacht"],
  ["another one", { from: 0, to: 5, insert: "Tag" }, "Tag Schlacht"],
])("goes to the caret once the word became %s", async (_what, changes, expected) => {
  const { editor, view, start, pick, effect } = mountRhymes("Nacht", 2);
  await start();
  view.dispatch({ changes });
  editor.setCaretOffset(view.state.doc.length);
  expect(effect()).toBe("am Cursor einfügen");
  await pick("Schlacht", "Nacht");
  expect(editor.getDocument()).toBe(expected);
});

it("goes to the caret, wherever it is by then, when there was no word to replace", async () => {
  const { editor, start, pick, effect } = mountRhymes("Nacht\n\nEnde ", 6);
  await start();
  editor.setCaretOffset(12);
  expect(effect()).toBe("am Cursor einfügen");
  await pick("Schlacht", "Nacht");
  expect(editor.getDocument()).toBe("Nacht\n\nEnde Schlacht");
});

it("stays closed while reading", async () => {
  const { editor, root, start } = mountRhymes("In tiefer Nacht");
  editor.setReading(true);
  await start();
  expect(root.hidden).toBe(true);
});

it.each([
  ["song.md", "In [der Nacht](https://beispiel.de)\n", ["Nacht"]],
  ["song.typ", "#strong[Nacht] <vers>\n", ["Nacht"]],
  ["song.md", "In der Nacht\n\n```\nlet code\n```\n\n", ["Nacht"]],
  ["song.md", "In der Nacht\n[mein Herz](https://beispiel.de) und ", ["Nacht", "Herz"]],
])("looks for words outside of the markup in %s: %j", async (path, text, queries) => {
  const { editor, start, input, texts } = mountRhymes(text);
  editor.setPath(path);
  await start();
  expect(input().value).toBe(queries[0]);
  expect(texts(".word-panel-other")).toEqual(queries.length > 1 ? queries : []);
});
