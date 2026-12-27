import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AUTOSAVE_MS, harness, openFile, settle, type Harness } from "./harness.testkit";

const PATH = "/p/a.md";
const OTHER = "/p/b.md";
const LONG_MS = 5_000;

const diskText = (h: Harness, path = PATH): string | undefined => h.ports.fs.files.get(path)?.text;

function deleteFile(h: Harness): void {
  h.ports.fs.files.delete(PATH);
  h.ports.fs.emit(PATH);
}

function writeFile(h: Harness, text: string): void {
  h.ports.fs.files.set(PATH, { text, ino: 99, mode: 0o100644 });
  h.ports.fs.emit(PATH);
}

async function opened(): Promise<Harness> {
  const h = await harness({ [PATH]: "base", [OTHER]: "other" });
  await openFile(h, PATH);
  await settle();
  return h;
}

/** Lets `work` wait for as long as it wants to. */
async function patiently<T>(work: Promise<T>): Promise<T> {
  await vi.advanceTimersByTimeAsync(LONG_MS);
  return work;
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("takes the text of a deleted file for unsaved, and leaves the file deleted", async () => {
  const h = await opened();
  const onStateChange = vi.fn();
  h.doc.onStateChange(onStateChange);
  deleteFile(h);
  await vi.advanceTimersByTimeAsync(LONG_MS);
  expect([h.doc.isDirty(), h.doc.savesItself(), onStateChange.mock.calls.length]).toEqual([true, false, 1]);
  expect([diskText(h), h.content.getText(), h.ports.fs.writes]).toEqual([undefined, "base", []]);
});

it.each([
  ["another file", (h: Harness) => h.doc.openRecent(OTHER)],
  ["a new document", (h: Harness) => h.doc.newDocument()],
  ["closing", (h: Harness) => h.ports.close()],
])("asks before %s, even right after the file was deleted", async (_what, leave: (h: Harness) => Promise<unknown>) => {
  const h = await opened();
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue("cancel");
  h.ports.fs.files.delete(PATH);
  await patiently(leave(h));
  expect(ask).toHaveBeenCalledOnce();
  expect([h.doc.path(), h.content.getText(), diskText(h)]).toEqual([PATH, "base", undefined]);
  ask.mockResolvedValue("save");
  await patiently(leave(h));
  expect(diskText(h)).toBe("base");
});

it("lets go of the text when the writer says so", async () => {
  const h = await opened();
  deleteFile(h);
  await patiently(h.doc.openRecent(OTHER));
  expect([h.doc.path(), h.doc.isDirty(), diskText(h)]).toEqual([OTHER, false, undefined]);
});

it("creates the file again when the writer goes on", async () => {
  const h = await opened();
  deleteFile(h);
  await vi.advanceTimersByTimeAsync(LONG_MS);
  h.content.type("base and more");
  await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
  expect([diskText(h), h.doc.isDirty(), h.doc.savesItself()]).toEqual(["base and more", false, true]);
});

it.each(["base", "changed"])("raises no alarm when a program deletes the file to save %j", async (text) => {
  const h = await opened();
  deleteFile(h);
  await vi.advanceTimersByTimeAsync(300);
  writeFile(h, text);
  await vi.advanceTimersByTimeAsync(LONG_MS);
  expect([h.content.getText(), h.doc.isDirty(), h.ports.dialogs.conflictsAsked]).toEqual([text, false, []]);
});

it("counts the text as saved again once the same file is back", async () => {
  const h = await opened();
  deleteFile(h);
  await vi.advanceTimersByTimeAsync(LONG_MS);
  writeFile(h, "base");
  await settle();
  expect(h.doc.isDirty()).toBe(false);
});

it("asks which text wins when another file takes the place much later", async () => {
  const h = await opened();
  deleteFile(h);
  await vi.advanceTimersByTimeAsync(LONG_MS);
  writeFile(h, "foreign");
  await settle();
  expect(h.ports.dialogs.conflictsAsked).toEqual(["a.md"]);
  expect([diskText(h), h.content.getText()]).toEqual(["base", "base"]);
});

it("raises no alarm for a file renamed here", async () => {
  const h = await opened();
  await h.doc.rename("c");
  h.ports.fs.emit(PATH);
  await vi.advanceTimersByTimeAsync(LONG_MS);
  expect([h.doc.path(), h.doc.isDirty()]).toEqual(["/p/c.md", false]);
});

it("raises no alarm for a file that may merely not be read", async () => {
  const h = await opened();
  vi.spyOn(h.ports.fs, "readText").mockRejectedValue(new Error("Permission denied"));
  h.ports.fs.emit(PATH);
  await vi.advanceTimersByTimeAsync(LONG_MS);
  expect(h.doc.isDirty()).toBe(false);
});

it("tells unsaved text that still gets to disk from text that does not", async () => {
  const h = await opened();
  const write = vi.spyOn(h.ports.fs, "writeText").mockRejectedValue(new Error("Disk full"));
  h.content.type("more");
  expect(h.doc.savesItself()).toBe(true);
  await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
  expect([h.doc.isDirty(), h.doc.savesItself()]).toEqual([true, false]);
  write.mockRestore();
  h.content.type("more and more");
  await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
  expect([h.doc.isDirty(), h.doc.savesItself()]).toEqual([false, true]);
});
