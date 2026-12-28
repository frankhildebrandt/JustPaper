// @vitest-environment happy-dom
import { openSearchPanel, searchPanelOpen } from "@codemirror/search";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Assistant } from "./assistant/assistant";
import { harness, openFile } from "./document/harness.testkit";
import { el } from "./dom";
import { mountEditor } from "./markdown/editor.testkit";
import { bindTextPanel } from "./textPanel";
import { closePanelWithText, panelCommands } from "./textPanelUse";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

async function mount() {
  const { editor, view } = mountEditor();
  const files = await harness({ "/p/a.md": "a", "/p/b.md": "b" });
  await openFile(files, "/p/a.md");
  const root = document.createElement("section");
  document.body.append(root);
  const panel = bindTextPanel(root, () => {});
  closePanelWithText(panel, editor, files.doc);
  panel.area("Hilfe", () => {}).show([], []);
  const escape = (init: KeyboardEventInit = {}) =>
    view.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", keyCode: 27, bubbles: true, cancelable: true, ...init }));
  return { editor, view, files, panel, escape };
}

it("closes the panel with its document, but not when that gets another name", async () => {
  const { files, panel } = await mount();
  files.ports.dialogs.nextPick = "/p/c.md";
  await files.doc.saveAs();
  await files.doc.rename("d");
  expect([files.doc.path(), panel.isOpen()]).toEqual(["/p/d.md", true]);
  await files.doc.openRecent("/p/b.md");
  expect(panel.isOpen()).toBe(false);
});

it("closes the panel for a new document, even in place of an untitled one", async () => {
  const { files, panel } = await mount();
  await files.doc.newDocument();
  expect(panel.isOpen()).toBe(false);
  panel.area("Hilfe", () => {}).show([], []);
  files.content.type("verworfen");
  await files.doc.newDocument();
  expect(panel.isOpen()).toBe(false);
});

it("closes the panel when reading begins, and lets one open while reading", async () => {
  const { editor, panel } = await mount();
  editor.setDrafting(true);
  expect(panel.isOpen()).toBe(true);
  editor.setReading(true);
  expect(panel.isOpen()).toBe(false);
  panel.area("Hilfe", () => {}).show([], []);
  editor.setPath("/p/c.md");
  expect(panel.isOpen()).toBe(true);
});

it("closes the panel on Escape in the text, once nothing else needs that key", async () => {
  const { view, panel, escape } = await mount();
  escape({ isComposing: true });
  escape({ keyCode: 229 });
  openSearchPanel(view);
  escape();
  expect([searchPanelOpen(view.state), panel.isOpen()]).toEqual([false, true]);
  expect(escape()).toBe(false);
  expect(panel.isOpen()).toBe(false);
  expect(escape()).toBe(true);
});

it("leaves Escape to the link helper", async () => {
  const { editor, panel, escape } = await mount();
  editor.setLinkHelperKeys(() => true);
  escape();
  expect(panel.isOpen()).toBe(true);
});

it("shows new content from its top and scrolls only for the arrow keys", async () => {
  const { panel } = await mount();
  const buttons = ["Eins", "Zwei"].map((text) => el("button", { text }));
  const focused = buttons.map((node) => vi.spyOn(node, "focus"));
  const scrolled = vi.spyOn(HTMLElement.prototype, "scrollIntoView");
  panel.area("Andere", () => {}).show([], buttons);
  expect(focused[0]).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
  expect(document.activeElement).toBe(buttons[0]);
  expect(scrolled).not.toHaveBeenCalled();
  buttons[0].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  expect(focused[1]).toHaveBeenCalledExactlyOnceWith();
  expect(scrolled).toHaveBeenCalledOnce();
});

it("opens no helper behind the settings", async () => {
  const run = vi.fn();
  const assistant = { improve: run, continueText: run, rhyme: run, check: run, findSources: run, learn: run } as unknown as Assistant;
  let isCovered = true;
  const commands = panelCommands({ rhymes: { open: run }, synonyms: { open: run }, assistant }, () => isCovered);
  const all = async () => {
    commands.openRhymes();
    commands.openSynonyms();
    const { improve, continueText, rhyme, check, findSources, learn } = commands.assistant;
    await Promise.all([improve(), continueText(), rhyme(), check(), findSources(), learn()]);
  };
  await all();
  expect(run).not.toHaveBeenCalled();
  isCovered = false;
  await all();
  expect(run).toHaveBeenCalledTimes(8);
});
