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

  it("is followed when the system reports both names", async () => {
    const h = await opened();
    move(h, PATH, NEW);
    h.ports.fs.report([PATH, NEW], "renamed");
    await wait(LONG_MS);
    expect(h.doc.path()).toBe(NEW);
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

  it("gets the text when it is renamed during a save", async () => {
    const h = await opened();
    h.content.type("more");
    const write = h.ports.fs.gate(`${PATH}${ATOMIC_TEMP_SUFFIX}`);
    const saving = h.doc.save();
    await settle();
    await renameOutside(h);
    write.release();
    await wait(LONG_MS);
    expect(await saving).toBe(true);
    expect(files(h)).toEqual({ [NEW]: "more", [OTHER]: "other" });
    expect([h.doc.path(), questions(h)]).toEqual([NEW, []]);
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

  it("gets the version the user keeps when it is renamed during the question", async () => {
    const h = await opened();
    let answer = (): void => undefined;
    vi.spyOn(h.ports.dialogs, "askReloadExternalChange").mockImplementation(
      () => new Promise((resolve) => (answer = () => resolve("keep"))),
    );
    h.content.type("mine");
    h.ports.fs.files.get(PATH)!.text = "theirs";
    h.ports.fs.emit(PATH);
    await settle();
    await renameOutside(h);
    answer();
    await wait(LONG_MS);
    expect(files(h)).toEqual({ [NEW]: "mine", [OTHER]: "other" });
    expect(h.doc.path()).toBe(NEW);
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
    h.ports.fs.report([PATH, "/p/a.bak"], "renamed");
    await wait(700);
    h.ports.fs.files.set(PATH, { text: "saved elsewhere", ino: 99, mode: 0o100644 });
    h.ports.fs.emit(PATH);
    await wait(LONG_MS);
    expect([h.doc.path(), h.content.getText()]).toEqual([PATH, "saved elsewhere"]);
    h.ports.fs.files.delete(PATH);
    h.ports.fs.report([PATH], "removed");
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

  it.each([
    ["moved to another folder", ["/p/sub/b.md"]],
    ["moved to another folder, with both names reported", [PATH, "/p/sub/b.md"]],
  ])("is missing when it was %s", async (_what, reported) => {
    const h = await opened();
    move(h, PATH, "/p/sub/b.md");
    h.ports.fs.report([PATH, ...reported.slice(1)], reported.length > 1 ? "renamed" : "changed");
    await wait(LONG_MS);
    expect([h.doc.path(), h.doc.isFileMissing()]).toEqual([PATH, true]);
  });

  it("is missing when its new name is out of reach", async () => {
    const h = await opened();
    vi.spyOn(h.ports.fs, "lstat").mockRejectedValue(new Error("forbidden path"));
    await renameOutside(h);
    await wait(LONG_MS);
    expect([h.doc.path(), h.doc.isFileMissing()]).toEqual([PATH, true]);
  });

  it("is missing when it was deleted and a new file got its inode", async () => {
    const h = await opened();
    const { ino } = h.ports.fs.files.get(PATH)!;
    h.ports.fs.files.delete(PATH);
    h.ports.fs.report([PATH], "removed");
    h.ports.fs.files.set(NEW, { text: "new", ino, mode: 0o100644 });
    h.ports.fs.emit(NEW);
    await wait(LONG_MS);
    expect([h.doc.path(), h.doc.isFileMissing(), h.content.getText()]).toEqual([PATH, true, "base"]);
  });

  it("is not read when only another file changes", async () => {
    const h = await opened();
    const read = vi.spyOn(h.ports.fs, "readText");
    h.ports.fs.emit(OTHER);
    await wait(LONG_MS);
    expect(read).not.toHaveBeenCalled();
  });
});

describe("a system without inode numbers", () => {
  async function openedOnWindows(): Promise<Harness> {
    const h = await opened();
    const { lstat } = h.ports.fs;
    h.ports.fs.lstat = async (path) => ({ ...(await lstat(path)), ino: null, dev: null });
    await h.doc.save();
    await settle();
    return h;
  }

  it("follows only what is reported as a rename", async () => {
    const h = await openedOnWindows();
    move(h, PATH, NEW);
    h.ports.fs.report([PATH, NEW], "renamed");
    await wait(LONG_MS);
    expect(h.doc.path()).toBe(NEW);
    await renameOutside(h, NEW, PATH);
    await wait(LONG_MS);
    expect([h.doc.path(), h.doc.isFileMissing()]).toEqual([NEW, true]);
  });
});

it("recognizes a Windows file whatever separators the event uses", async () => {
  const path = "C:/p/a.md";
  const h = await harness({ [path]: "base" });
  await openFile(h, path);
  await settle();
  h.ports.fs.files.get(path)!.text = "changed";
  const report = vi.spyOn(h.ports.fs, "readText");
  h.ports.fs.report(["C:/p\\a.md"], "changed");
  await settle();
  expect([report.mock.calls.length > 0, h.content.getText()]).toEqual([true, "changed"]);
});
