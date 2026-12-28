import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ATOMIC_TEMP_SUFFIX } from "./atomicWrite";
import { anotherWindow, AUTOSAVE_MS, harness, openFile, settle, type Harness } from "./harness.testkit";

const PATH = "/p/a.md";
const NEW = "/p/b.md";
const OTHER = "/p/other.md";
const EVENT_MS = 300;
const LONG_MS = 5_000;

const wait = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
const files = (h: Harness): Record<string, string> =>
  Object.fromEntries([...h.ports.fs.files].map(([path, { text }]) => [path, text]));
const questions = (h: Harness): string[] => {
  const { conflictsAsked, missingAsked, errors } = h.ports.dialogs;
  return [...conflictsAsked, ...missingAsked, ...errors];
};

async function opened(): Promise<Harness> {
  const h = await harness({ [PATH]: "base", [OTHER]: "other" });
  await openFile(h, OTHER);
  await openFile(h, PATH);
  await settle();
  return h;
}

/** Moves a file outside the app, without a report. */
function move(h: Harness, from: string, to: string): void {
  const { files: disk } = h.ports.fs;
  disk.set(to, disk.get(from)!);
  disk.delete(from);
}

/** Renames the file outside the app; as on macOS, only the new name is reported, and late. */
async function renameOutside(h: Harness, from = PATH, to = NEW): Promise<void> {
  move(h, from, to);
  await wait(EVENT_MS);
  h.ports.fs.emit(to);
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("a file renamed in its folder", () => {
  it("is followed with its caret, recents and history", async () => {
    const h = await opened();
    h.content.setCaretOffset(3);
    const onSession = vi.fn();
    h.doc.onSessionChange(onSession);
    await renameOutside(h);
    await wait(LONG_MS);
    expect([h.doc.path(), h.doc.isDirty(), h.doc.isFileMissing()]).toEqual([NEW, false, false]);
    expect(h.doc.recents()).toEqual([NEW, OTHER]);
    expect([h.content.getCaretOffset(), onSession.mock.calls.length]).toEqual([3, 1]);
    await h.doc.goBack();
    await h.doc.goForward();
    expect([h.doc.path(), h.content.getCaretOffset(), questions(h)]).toEqual([NEW, 3, []]);
  });

  it("is followed through several names", async () => {
    const h = await opened();
    await renameOutside(h);
    await renameOutside(h, NEW, "/p/c.md");
    await wait(LONG_MS);
    await renameOutside(h, "/p/c.md", "/p/d.md");
    await wait(LONG_MS);
    expect(h.doc.path()).toBe("/p/d.md");
  });

  it("gets the unsaved text, whether it is saved before or after the report", async () => {
    for (const typedBefore of [0, AUTOSAVE_MS - 10]) {
      const h = await opened();
      h.content.type("more");
      await wait(typedBefore);
      await renameOutside(h);
      await wait(LONG_MS);
      expect(files(h)).toEqual({ [NEW]: "more", [OTHER]: "other" });
      expect([h.doc.path(), h.doc.isDirty(), questions(h)]).toEqual([NEW, false, []]);
    }
  });

  it("gets the text that is saved by hand right after", async () => {
    const h = await opened();
    h.content.type("more");
    const renaming = renameOutside(h);
    const saving = h.doc.save();
    await renaming;
    await wait(LONG_MS);
    expect(await saving).toBe(true);
    expect(files(h)).toEqual({ [NEW]: "more", [OTHER]: "other" });
  });

  it("is followed right after a save, which replaces the file", async () => {
    const h = await opened();
    h.content.type("more");
    await h.doc.save();
    await renameOutside(h);
    await wait(LONG_MS);
    expect([h.doc.path(), files(h)]).toEqual([NEW, { [NEW]: "more", [OTHER]: "other" }]);
  });

  it("is reloaded when it was changed as well", async () => {
    const h = await opened();
    h.ports.fs.files.get(PATH)!.text = "changed";
    await renameOutside(h);
    await wait(LONG_MS);
    expect([h.doc.path(), h.content.getText()]).toEqual([NEW, "changed"]);
  });

  it("is left for another file without a question", async () => {
    const h = await opened();
    const leaving = h.doc.openRecent(OTHER);
    await renameOutside(h);
    await wait(LONG_MS);
    await leaving;
    const second = await opened();
    move(second, PATH, NEW);
    const leavingSecond = second.doc.openRecent(OTHER);
    await wait(EVENT_MS);
    second.ports.fs.emit(NEW);
    await wait(LONG_MS);
    await leavingSecond;
    expect([second.doc.path(), questions(h), questions(second)]).toEqual([OTHER, [], []]);
    expect(second.doc.recents()).toEqual([OTHER, NEW]);
  });

  it("is followed in every window, also after a rename in one of them", async () => {
    const first = await opened();
    const second = await anotherWindow(first);
    await openFile(second, PATH);
    await settle();
    expect(await first.doc.rename("b")).toBe(true);
    await wait(LONG_MS);
    expect([first.doc.path(), second.doc.path()]).toEqual([NEW, NEW]);
    await renameOutside(first, NEW, PATH);
    await wait(LONG_MS);
    expect([first.doc.path(), second.doc.path()]).toEqual([PATH, PATH]);
    expect([questions(first), questions(second)]).toEqual([[], []]);
  });
});

describe("a change of upper and lower case only", () => {
  it.each(["base", "more"])("is followed with the text %j", async (text) => {
    const h = await opened();
    h.ports.fs.caseInsensitive = true;
    h.content.type(text);
    await renameOutside(h, PATH, "/p/A.md");
    await wait(LONG_MS);
    expect([h.doc.path(), files(h)["/p/A.md"], questions(h)]).toEqual(["/p/A.md", text, []]);
    expect(h.ports.fs.files.size).toBe(2);
  });
});

describe("a file that is not followed", () => {
  it("is saved by another program that moves the old one to a backup", async () => {
    const h = await opened();
    move(h, PATH, "/p/a.bak");
    h.ports.fs.emit("/p/a.bak");
    await wait(700);
    h.ports.fs.files.set(PATH, { text: "saved elsewhere", ino: 99, mode: 0o100644 });
    h.ports.fs.emit(PATH);
    await wait(LONG_MS);
    expect([h.doc.path(), h.content.getText()]).toEqual([PATH, "saved elsewhere"]);
    h.ports.fs.files.delete(PATH);
    h.ports.fs.emit(PATH);
    await wait(LONG_MS);
    expect([h.doc.path(), h.doc.isFileMissing()]).toEqual([PATH, true]);
  });

  it("asks about unsaved text when another program saves by renaming", async () => {
    const h = await opened();
    h.ports.dialogs.conflictChoice = "cancel";
    h.content.type("mine");
    move(h, PATH, "/p/a.bak");
    h.ports.fs.emit("/p/a.bak");
    const saving = h.doc.save();
    await wait(500);
    h.ports.fs.files.set(PATH, { text: "theirs", ino: 99, mode: 0o100644 });
    await wait(LONG_MS);
    expect(await saving).toBe(false);
    expect([h.doc.path(), files(h)[PATH], h.content.getText()]).toEqual([PATH, "theirs", "mine"]);
    expect(questions(h)).toContain("a.md");
  });

  it("is not overwritten when it comes back at the last moment", async () => {
    const h = await opened();
    h.ports.dialogs.conflictChoice = "cancel";
    h.content.type("mine");
    move(h, PATH, "/p/sub/a.md");
    const saving = h.doc.save();
    await wait(950);
    h.ports.fs.files.set(PATH, { text: "theirs", ino: 99, mode: 0o100644 });
    await wait(LONG_MS);
    expect(await saving).toBe(false);
    expect([files(h)[PATH], h.content.getText()]).toEqual(["theirs", "mine"]);
    expect(questions(h)).toContain("a.md");
  });

  it.each([false, true])("is no backup of an unreadable file, unknown: %j", async (isUnknown) => {
    const h = await opened();
    const { fs } = h.ports;
    const { readText, lstat } = fs;
    move(h, PATH, "/p/a.bak");
    fs.files.set(PATH, { text: "too large", ino: 99, mode: 0o100644 });
    fs.readText = async (path) => {
      if (fs.files.get(path)?.ino === 99) {
        throw new Error("too large");
      }
      return readText(path);
    };
    fs.lstat = async (path) => (isUnknown ? Promise.reject(new Error("denied")) : lstat(path));
    fs.emit(PATH);
    await wait(LONG_MS);
    fs.files.delete(PATH);
    fs.emit(PATH);
    await wait(LONG_MS);
    expect([h.doc.path(), h.doc.isFileMissing()]).toEqual([PATH, true]);
  });

  it("is missing when it was moved to another folder", async () => {
    const h = await opened();
    move(h, PATH, "/p/sub/a.md");
    h.ports.fs.emit(PATH);
    await wait(LONG_MS);
    expect([h.doc.path(), h.doc.isFileMissing()]).toEqual([PATH, true]);
  });

  it("is missing when its new name is out of reach or unknown, as on Windows", async () => {
    const h = await opened();
    h.ports.fs.findRenamed = async () => null;
    await renameOutside(h);
    await wait(LONG_MS);
    expect([h.doc.path(), h.doc.isFileMissing()]).toEqual([PATH, true]);
  });

  it("is not read when only another file changes", async () => {
    const h = await opened();
    const read = vi.spyOn(h.ports.fs, "readText");
    h.ports.fs.emit(OTHER);
    await wait(LONG_MS);
    expect(read).not.toHaveBeenCalled();
  });
});

it("loses no text when the file is renamed during a save", async () => {
  const h = await opened();
  h.content.type("more");
  const write = h.ports.fs.gate(`${PATH}${ATOMIC_TEMP_SUFFIX}`);
  const saving = h.doc.save();
  await settle();
  await renameOutside(h);
  write.release();
  await wait(LONG_MS);
  expect(await saving).toBe(true);
  expect(files(h)[h.doc.path()!]).toBe("more");
});

it("asks about a deleted file although the search for a new name hangs", async () => {
  const h = await opened();
  h.ports.fs.findRenamed = () => new Promise(() => undefined);
  h.ports.fs.files.delete(PATH);
  const closing = h.ports.close();
  await wait(LONG_MS);
  await closing;
  expect(h.ports.dialogs.missingAsked).toEqual(["a.md"]);
});

it.each([
  ["is refused", () => Promise.reject(new Error("forbidden path"))],
  ["hangs", () => new Promise<boolean>(() => undefined)],
])("asks on closing when the access to the new name %s", async (_, exists) => {
  const h = await opened();
  h.ports.fs.exists = exists;
  await renameOutside(h);
  await wait(LONG_MS);
  expect([h.doc.path(), h.doc.isFileMissing()]).toEqual([PATH, true]);
  const closing = h.ports.close();
  await wait(LONG_MS);
  expect([await closing, h.ports.dialogs.missingAsked]).toEqual([true, ["a.md"]]);
});

it("closes without a question right after a rename", async () => {
  const h = await opened();
  move(h, PATH, NEW);
  const closing = h.ports.close();
  await wait(LONG_MS);
  expect([await closing, h.doc.path(), questions(h)]).toEqual([true, NEW, []]);
});
