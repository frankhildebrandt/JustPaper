// @vitest-environment happy-dom
import { afterEach, expect, it, onTestFinished, vi } from "vitest";
import { bindDocument } from "./document";
import { createFakePorts } from "./document/fakePorts.testkit";
import { mountEditor } from "./markdown/editor.testkit";
import { bindProjectCommands } from "./projectCommands";
import {
  bindPalette,
  type PaletteItem,
  type PaletteOpenOptions,
} from "./palette";

function mount() {
  const root = document.createElement("section");
  root.hidden = true;
  const input = document.createElement("input");
  const results = document.createElement("ul");
  const editor = document.createElement("textarea");
  root.append(input, results);
  document.body.append(editor, root);
  editor.focus();
  const palette = bindPalette(root, input, results);
  onTestFinished(palette.disconnect);
  const key = (key: string, shiftKey = false) =>
    input.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, cancelable: true }));
  const type = (text: string) => {
    input.value = text;
    input.dispatchEvent(new Event("input"));
  };
  return { ...palette, editor, root, results, key, type };
}

const item = (title: string) => ({ id: title, title });
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const options = (load: PaletteOpenOptions["load"]) => ({
  load,
  placeholder: "Search",
  onPick: vi.fn(),
});

afterEach(() => document.body.replaceChildren());

it("flushes a changed query on Enter and resets selection before opening the result", async () => {
  const palette = mount();
  const search = options((query) =>
    query ? [item("new")] : [item("first"), item("second")],
  );
  palette.open(search);
  await flush();
  palette.key("ArrowDown");
  palette.type("ne");
  palette.key("Enter");
  await flush();
  expect(search.onPick).toHaveBeenCalledWith(item("new"), { newWindow: false });
  expect(document.activeElement).toBe(palette.editor);
});

it("never selects an item from another command when an earlier Enter is still pending", async () => {
  const palette = mount();
  let resolve!: (items: PaletteItem[]) => void;
  const pending = new Promise<PaletteItem[]>((done) => {
    resolve = done;
  });
  const first = options((query) => (query ? pending : [item("previous")]));
  const second = options(() => [item("other project")]);
  palette.open(first);
  await flush();
  palette.type("pending");
  palette.key("Enter");
  await flush();
  palette.open(second);
  await flush();
  resolve([item("stale")]);
  await flush();
  expect(first.onPick).not.toHaveBeenCalled();
  expect(second.onPick).not.toHaveBeenCalled();
  expect(palette.results.textContent).toBe("other project");
  palette.key("Escape");
  expect(palette.root.hidden).toBe(true);
});

it("waits for the initial results on Enter and leaves failed loads unselectable", async () => {
  const palette = mount();
  let resolve!: (items: PaletteItem[]) => void;
  const search = options(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  palette.open(search);
  palette.key("Enter");
  await flush();
  resolve([item("loaded")]);
  await flush();
  expect(search.onPick).toHaveBeenCalledWith(item("loaded"), { newWindow: false });
  const broken = options(() => {
    throw new Error("offline");
  });
  palette.open(broken);
  palette.key("Enter");
  await flush();
  expect(broken.onPick).not.toHaveBeenCalled();
  expect(palette.results.querySelector('[role="status"]')?.textContent).toMatch(
    /nicht geladen/,
  );
});

function project(files: Record<string, string>) {
  const palette = mount();
  const { editor } = mountEditor();
  const ports = createFakePorts(files);
  const doc = bindDocument(
    {
      ...editor,
      getText: editor.getDocument,
      setText: editor.setDocument,
    },
    ports,
  );
  onTestFinished(doc.disconnect);
  const openInNewWindow = vi.fn();
  const commands = bindProjectCommands(doc, editor, palette, openInNewWindow);
  const openFolder = async () => {
    ports.dialogs.nextPick = "/p";
    await doc.openFolder();
  };
  return { palette, ports, doc, commands, editor, openFolder, openInNewWindow };
}

it("distinguishes a missing project from an unreadable one and retries on reopen", async () => {
  const { commands, ports, palette, openFolder } = project({});
  commands.quickOpen();
  await flush();
  expect(palette.results.textContent).toContain("Kein Projekt");
  await openFolder();
  ports.projectError = new Error("Too many files");
  commands.quickOpen();
  await flush();
  expect(palette.results.textContent).toContain("nicht geladen");
  ports.projectError = null;
  ports.projectFiles = ["recovered.md"];
  commands.quickOpen();
  await flush();
  expect(palette.results.textContent).toBe("recovered.md");
});

it("follows a wiki link to the matching sibling when the name occurs in two folders", async () => {
  const { commands, ports, palette, doc, openFolder } = project({
    "/p/b/index.md": "see [[todo]]",
    "/p/b/todo.md": "sibling",
    "/p/a/todo.md": "other",
  });
  ports.projectFiles = ["a/todo.md", "b/todo.md", "b/index.md"];
  await openFolder();
  await doc.openProjectFile("b/index.md");
  commands.jumpOutgoing();
  await flush();
  expect(palette.results.textContent).toContain("b/todo.md");
  palette.key("Enter");
  await flush();
  expect(doc.path()).toBe("/p/b/todo.md");
});

it("opens a project search result at the right line when the path contains a colon", async () => {
  const { commands, ports, palette, doc, editor, openFolder } = project({
    "/p/notes/a:b.md": "one\ntwo\nmatch",
  });
  ports.project.search = async (_root, query) =>
    query === "match" ? [{ path: "notes/a:b.md", line: 3, text: "match" }] : [];
  await openFolder();
  commands.findInProject();
  palette.type("match");
  palette.key("Enter");
  await flush();
  expect(doc.path()).toBe("/p/notes/a:b.md");
  expect(editor.getCaretOffset()).toBe(8);
});

it("finds source files but no images and opens a pick in a new window with Mod-Enter", async () => {
  const { commands, ports, palette, doc, openFolder, openInNewWindow } = project({});
  ports.projectFiles = ["note.md"];
  ports.project.listAssets = async () => ["config.lua", "Makefile", "photo.png", "app.bin"];
  await openFolder();
  commands.quickOpen();
  await flush();
  const titles = Array.from(palette.results.children, (row) => row.textContent);
  expect(titles).toEqual(["note.md", "config.lua", "Makefile"]);
  palette.type("lua");
  palette.root
    .querySelector("input")!
    .dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", metaKey: true }));
  await flush();
  expect(openInNewWindow).toHaveBeenCalledWith("/p/config.lua", undefined);
  expect(doc.path()).toBeNull();
});

it("starts with the first query, selected for typing over, and steps on with Tab", async () => {
  const palette = mount();
  const search = { ...options((query) => [item(query)]), queries: ["Nacht", "Herz", "Regen"] };
  palette.open(search);
  await flush();
  const input = palette.root.querySelector("input")!;
  expect([input.value, input.selectionStart, input.selectionEnd]).toEqual(["Nacht", 0, 5]);
  expect(palette.root.dataset.hint).toContain("⇥");
  const shown = async (press: () => unknown) => {
    press();
    await flush();
    return palette.results.textContent;
  };
  expect(await shown(() => palette.key("Tab"))).toBe("Herz");
  expect(await shown(() => palette.key("Tab"))).toBe("Regen");
  expect(await shown(() => palette.key("Tab"))).toBe("Nacht");
  expect(await shown(() => palette.key("Tab", true))).toBe("Regen");
  input.value = "typed";
  expect(await shown(() => palette.key("Tab"))).toBe("Nacht");
  palette.key("Enter");
  await flush();
  expect(search.onPick).toHaveBeenCalledWith(item("Nacht"), { newWindow: false });
});

it("leaves Tab alone and shows no hint without queries", async () => {
  const palette = mount();
  palette.open(options(() => [item("first")]));
  await flush();
  expect(palette.root.dataset.hint).toBe("");
  expect(palette.key("Tab")).toBe(true);
});
