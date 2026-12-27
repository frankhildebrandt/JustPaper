import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AUTOSAVE_MS, harness, openFile, settle, type Harness } from "./harness.testkit";

const PATH = "/p/a.md";

async function opened(): Promise<Harness> {
  const h = await harness({ [PATH]: "base" });
  await openFile(h, PATH);
  await settle();
  return h;
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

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

it("remembers a failed save of an unchanged text until one succeeds", async () => {
  const h = await opened();
  const onStateChange = vi.fn();
  h.doc.onStateChange(onStateChange);
  const read = vi.spyOn(h.ports.fs, "readText").mockRejectedValue(new Error("Permission denied"));
  expect(await h.doc.save()).toBe(false);
  expect([h.doc.isDirty(), h.doc.savesItself(), onStateChange.mock.calls.length]).toEqual([false, false, 1]);
  read.mockRestore();
  expect(await h.doc.save()).toBe(true);
  expect(h.doc.savesItself()).toBe(true);
});
