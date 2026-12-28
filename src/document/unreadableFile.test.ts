import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DocumentTooLargeError } from "./errors";
import { AUTOSAVE_MS, harness, openFile, type Harness } from "./harness.testkit";

const PATH = "/p/a.md";
const NOTICE =
  "„a.md“ kann nicht gelesen werden und wurde deshalb nicht überschrieben. Der Text im Editor ist nicht gespeichert. „Speichern unter …“ ist weiter möglich.";

const diskText = (h: Harness, path = PATH): string | undefined => h.ports.fs.files.get(path)?.text;

/** Makes every read fail until the returned function is called. */
function blockReads(h: Harness, error: Error = new Error("Permission denied")): () => void {
  const read = vi.spyOn(h.ports.fs, "readText").mockRejectedValue(error);
  return () => read.mockRestore();
}

/** Opens the file and types "mine"; the disk then holds text the app has not seen. */
async function opened(): Promise<Harness> {
  const h = await harness({ [PATH]: "base" });
  await openFile(h, PATH);
  h.ports.fs.files.get(PATH)!.text = "unseen";
  h.content.type("mine");
  return h;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

it.each([
  ["no permission", new Error("Permission denied")],
  ["invalid UTF-8", new TypeError("The encoded data was not valid.")],
  ["too large", new DocumentTooLargeError()],
])("never overwrites a file that cannot be read (%s) and says so on every save", async (_, error) => {
  const h = await opened();
  blockReads(h, error);
  expect(await h.doc.save()).toBe(false);
  expect(await h.doc.save()).toBe(false);
  expect(h.ports.fs.writes).toEqual([]);
  expect(diskText(h)).toBe("unseen");
  expect(h.content.getText()).toBe("mine");
  expect(h.doc.isDirty()).toBe(true);
  expect(h.ports.dialogs.errors).toEqual([NOTICE, NOTICE]);
});

it("reports an unreadable file once while autosaving and saves again once it is readable", async () => {
  const h = await opened();
  h.ports.fs.files.get(PATH)!.text = "base";
  const unblock = blockReads(h);
  await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
  h.content.type("mine too");
  await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
  expect(h.ports.dialogs.errors).toEqual([NOTICE]);
  expect(diskText(h)).toBe("base");
  unblock();
  h.content.type("mine at last");
  await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
  expect(diskText(h)).toBe("mine at last");
  expect(h.doc.isDirty()).toBe(false);
});

it("lets Save As replace an unreadable file", async () => {
  const h = await opened();
  blockReads(h);
  h.ports.dialogs.nextPick = PATH;
  expect(await h.doc.saveAs()).toBe(true);
  expect(diskText(h)).toBe("mine");
  expect(h.ports.dialogs.errors).toEqual([]);
});

it.each(["keep", "reload"] as const)(
  "leaves the file alone when it became unreadable before the answer %s",
  async (choice) => {
    const h = await opened();
    h.ports.dialogs.askReloadExternalChange = async () => {
      blockReads(h);
      return choice;
    };
    expect(await h.doc.save()).toBe(false);
    expect(diskText(h)).toBe("unseen");
    expect(h.content.getText()).toBe("mine");
    expect(h.ports.dialogs.errors).toEqual([NOTICE]);
  },
);

it.each([
  { choice: "save", closes: false },
  { choice: "cancel", closes: false },
  { choice: "discard", closes: true },
] as const)("asks once on closing over an unreadable file ($choice)", async ({ choice, closes }) => {
  const h = await opened();
  blockReads(h);
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue(choice);
  expect(await h.ports.close()).toBe(closes);
  expect(ask).toHaveBeenCalledTimes(1);
  expect(diskText(h)).toBe("unseen");
  expect(h.content.getText()).toBe("mine");
});
