import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AUTOSAVE_MS, harness, openFile, settle, type Harness } from "./harness.testkit";

const PATH = "/p/a.md";

async function opened(): Promise<Harness> {
  const h = await harness({ [PATH]: "base", "/p/b.md": "other" });
  await openFile(h, PATH);
  await settle();
  return h;
}

/** Changes the file outside the app, other text or null to delete it, and lets it be looked for. */
async function changeOutside(h: Harness, text: string | null): Promise<void> {
  if (text === null) {
    h.ports.fs.files.delete(PATH);
  } else {
    h.ports.fs.files.set(PATH, { text, ino: 99, mode: 0o100644 });
  }
  h.ports.fs.emit(PATH);
  await vi.advanceTimersByTimeAsync(1000);
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("notices that the open file is gone, without calling the text unsaved", async () => {
  const h = await opened();
  const onStateChange = vi.fn();
  h.doc.onStateChange(onStateChange);
  expect(h.doc.isFileMissing()).toBe(false);
  await changeOutside(h, null);
  expect([h.doc.isFileMissing(), h.doc.isDirty(), h.doc.savesItself()]).toEqual([true, false, true]);
  expect(onStateChange).toHaveBeenCalledOnce();
});

it.each(["base", "edited elsewhere"])("notices that the file is back with %j", async (text) => {
  const h = await opened();
  await changeOutside(h, null);
  await changeOutside(h, text);
  expect([h.doc.isFileMissing(), h.content.getText()]).toEqual([false, text]);
});

it("counts the file as there again once the text is saved", async () => {
  const h = await opened();
  await changeOutside(h, null);
  h.content.type("more");
  await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
  expect([h.doc.isFileMissing(), h.ports.fs.files.get(PATH)?.text]).toEqual([false, "more"]);
});

it("forgets a missing file along with its text", async () => {
  const h = await opened();
  await changeOutside(h, null);
  const leaving = h.doc.newDocument();
  await vi.advanceTimersByTimeAsync(2000);
  await leaving;
  expect([h.doc.path(), h.doc.isFileMissing()]).toEqual([null, false]);
});
