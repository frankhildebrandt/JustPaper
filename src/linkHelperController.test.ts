// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";
import { bindLinkHelper } from "./linkHelper";
import { bindLinkHelperController } from "./linkHelperController";
import { mountEditor } from "./markdown/editor.testkit";

function setup(listFiles: () => Promise<string[]>) {
  const { editor } = mountEditor();
  const root = document.createElement("div");
  const results = document.createElement("ul");
  root.append(results);
  editor.setDocument("See [[");
  const controller = bindLinkHelperController({
    editor,
    hasProject: () => true,
    currentPath: () => undefined,
    listFiles,
    anchor: () => ({ left: 0, top: 0 }),
    createView: (pick) => bindLinkHelper(root, results, pick),
  });
  const sync = (doc = editor.getDocument()) => {
    editor.setDocument(doc);
    editor.setCaretOffset(doc.length);
    controller.sync();
  };
  const items = () =>
    Array.from(results.querySelectorAll(".link-helper-item-name"), (el) => el.textContent);
  return { ...controller, sync, items, editor, results };
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

it("coalesces requests while typing and inserts only the latest match with its project path", async () => {
  const list = vi.fn(async () => ["Alpha.md", "notes/Beta.typ"]);
  const helper = setup(list);
  helper.sync();
  helper.sync("See [[bet");
  await flush();
  expect(list).toHaveBeenCalledOnce();
  expect(helper.items()).toEqual(["Beta.typ"]);
  expect(helper.results.querySelector(".link-helper-item-path")?.textContent).toBe("notes");
  expect(helper.handleKey("Enter")).toBe(true);
  expect(helper.editor.getDocument()).toBe("See [[notes/Beta]]");
});

it("names the extension of a pick whose stem belongs to another file as well", async () => {
  const helper = setup(async () => ["Kapitel.md", "Kapitel.markdown"]);
  helper.sync("See [[markdown");
  await flush();
  expect(helper.handleKey("Enter")).toBe(true);
  expect(helper.editor.getDocument()).toBe("See [[Kapitel.markdown]]");
});

it("ignores an old project response even when it arrives after the new project was cached", async () => {
  let finish!: (paths: string[]) => void;
  const old = new Promise<string[]>((resolve) => {
    finish = resolve;
  });
  const list = vi
    .fn<() => Promise<string[]>>()
    .mockReturnValueOnce(old)
    .mockResolvedValue(["New.md"]);
  const helper = setup(list);
  helper.sync();
  helper.forgetFiles();
  helper.sync();
  await flush();
  finish(["Old.md"]);
  await flush();
  helper.sync("See [[e");
  await flush();
  expect(helper.items()).toEqual(["New.md"]);
  expect(list).toHaveBeenCalledTimes(2);
});

it("retries after a read error and keeps Escape effective across pending refreshes", async () => {
  const list = vi
    .fn<() => Promise<string[]>>()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue(["A.md"]);
  const helper = setup(list);
  helper.sync();
  await flush();
  expect(helper.items()).toEqual([]);
  helper.sync();
  await flush();
  expect(helper.items()).toEqual(["A.md"]);
  helper.sync();
  expect(helper.handleKey("Escape")).toBe(true);
  helper.sync("See [[A");
  await flush();
  expect(helper.items()).toEqual([]);
  helper.sync("See ");
  helper.sync("See [[A");
  await flush();
  expect(helper.items()).toEqual(["A.md"]);
});

it("cannot insert a stale suggestion after switching to a source file before the next frame", async () => {
  const helper = setup(async () => ["A.md"]);
  helper.sync();
  await flush();
  helper.editor.setPath("main.lua");
  helper.results.firstElementChild!.dispatchEvent(new MouseEvent("mousedown"));
  expect(helper.editor.getDocument()).toBe("See [[");
  expect(helper.items()).toEqual([]);
});
