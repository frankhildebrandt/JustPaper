import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { harness, openFile, type Harness } from "./harness.testkit";

const PATH = "/p/a.md";
const NEXT = "/p/b.md";
const SAVED = "/p/saved.md";

/** Starts to save an open file elsewhere and does `meanwhile` before a place is chosen. */
async function saveAsDuring(meanwhile: (h: Harness) => unknown): Promise<Harness> {
  const h = await harness({ [PATH]: "base", [NEXT]: "next" });
  await openFile(h, PATH);
  h.ports.dialogs.pickSavePath = async () => {
    await meanwhile(h);
    return SAVED;
  };
  expect(await h.doc.saveAs()).toBe(true);
  return h;
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("saves the text it was chosen for, although another document is open by then", async () => {
  const h = await saveAsDuring((h) => h.doc.openRecent(NEXT));
  expect(h.ports.fs.files.get(SAVED)?.text).toBe("base");
  expect([h.doc.path(), h.content.getText()]).toEqual([NEXT, "next"]);
});

it("saves what was typed while the place was chosen", async () => {
  const h = await saveAsDuring((h) => h.content.type("base and more"));
  expect(h.ports.fs.files.get(SAVED)?.text).toBe("base and more");
  expect([h.doc.path(), h.doc.isDirty()]).toEqual([SAVED, false]);
});
