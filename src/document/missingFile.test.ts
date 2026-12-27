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

it("asks about a file that is deleted while the next one is read", async () => {
  const h = await opened();
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue("cancel");
  const reading = h.ports.fs.gateRead(OTHER);
  const opening = h.doc.openRecent(OTHER);
  await settle();
  deleteFile(h);
  await vi.advanceTimersByTimeAsync(LONG_MS);
  reading.release();
  await patiently(opening);
  expect(ask).toHaveBeenCalledOnce();
  expect([h.doc.path(), h.content.getText()]).toEqual([PATH, "base"]);
});

it("asks about a file that is deleted right before the next one is there", async () => {
  const h = await opened();
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue("cancel");
  const reading = h.ports.fs.gateRead(OTHER);
  const opening = h.doc.openRecent(OTHER);
  await settle();
  h.ports.fs.files.delete(PATH);
  reading.release();
  await patiently(opening);
  expect(ask).toHaveBeenCalledOnce();
  expect([h.doc.path(), h.content.getText()]).toEqual([PATH, "base"]);
});

it("does not create the file again with an autosave from before", async () => {
  const h = await opened();
  h.content.type("base and more");
  await vi.advanceTimersByTimeAsync(600);
  deleteFile(h);
  await vi.advanceTimersByTimeAsync(LONG_MS);
  expect([diskText(h), h.doc.isDirty(), h.doc.savesItself()]).toEqual([undefined, true, false]);
  h.content.type("base and even more");
  await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
  expect(diskText(h)).toBe("base and even more");
});

it("makes up for an autosave once the deleted file is back", async () => {
  const h = await opened();
  h.content.type("base and more");
  await vi.advanceTimersByTimeAsync(600);
  deleteFile(h);
  await vi.advanceTimersByTimeAsync(400);
  writeFile(h, "base");
  await vi.advanceTimersByTimeAsync(LONG_MS);
  expect([diskText(h), h.doc.isDirty()]).toEqual(["base and more", false]);
});

it("creates the file at once when the writer saves", async () => {
  const h = await opened();
  deleteFile(h);
  await settle();
  expect(await h.doc.save()).toBe(true);
  expect(diskText(h)).toBe("base");
});

it("takes two short absences for what they are", async () => {
  const h = await opened();
  const onStateChange = vi.fn();
  h.doc.onStateChange(onStateChange);
  deleteFile(h);
  await vi.advanceTimersByTimeAsync(400);
  writeFile(h, "base");
  await vi.advanceTimersByTimeAsync(500);
  deleteFile(h);
  await vi.advanceTimersByTimeAsync(200);
  writeFile(h, "base");
  await vi.advanceTimersByTimeAsync(LONG_MS);
  expect([h.doc.isDirty(), onStateChange.mock.calls.length]).toEqual([false, 0]);
});

it("looks again when the file was back only for a moment", async () => {
  const h = await opened();
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue("cancel");
  deleteFile(h);
  await settle();
  const leaving = h.doc.newDocument();
  await settle();
  const reading = h.ports.fs.gateRead(PATH);
  writeFile(h, "base");
  await settle();
  h.ports.fs.files.delete(PATH);
  reading.release();
  await patiently(leaving);
  expect(ask).toHaveBeenCalledOnce();
  expect([h.doc.path(), h.content.getText()]).toEqual([PATH, "base"]);
});

/** Puts the file back for just as long as it takes to notice that. */
async function flicker(h: Harness): Promise<void> {
  const reading = h.ports.fs.gateRead(PATH);
  writeFile(h, "base");
  await settle();
  h.ports.fs.files.delete(PATH);
  reading.release();
  await settle();
}

it("asks as soon as the file is gone a second time", async () => {
  const h = await opened();
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue("cancel");
  deleteFile(h);
  void h.doc.newDocument();
  await settle();
  await flicker(h);
  expect(ask).toHaveBeenCalledOnce();
});

it("makes up for an autosave only once", async () => {
  const h = await opened();
  h.content.type("base and more");
  await vi.advanceTimersByTimeAsync(600);
  deleteFile(h);
  await vi.advanceTimersByTimeAsync(300);
  await flicker(h);
  expect([diskText(h), h.doc.isDirty(), h.doc.savesItself()]).toEqual([undefined, true, false]);
});

/** Answers whether a file is there after the given times in turn, or never. */
function answerAfter(h: Harness, ...delays: (number | "never")[]) {
  const { fs } = h.ports;
  const isThere = fs.isThere;
  let asked = 0;
  return vi.spyOn(fs, "isThere").mockImplementation(async (path) => {
    const delay = delays[asked++ % delays.length]!;
    await new Promise((resolve) => delay !== "never" && setTimeout(resolve, delay));
    return isThere(path);
  });
}

const LEAVING: [string, (h: Harness) => Promise<unknown>, string | null][] = [
  ["another file", (h) => h.doc.openRecent(OTHER), OTHER],
  ["a new document", (h) => h.doc.newDocument(), null],
  ["closing", (h) => h.ports.close(), PATH],
];

it.each(LEAVING)("goes on to %s without a question when the file is there", async (_what, leave, path) => {
  const h = await opened();
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges");
  await leave(h);
  expect([h.doc.path(), ask.mock.calls.length]).toEqual([path, 0]);
});

it.each(LEAVING)("asks before %s when nobody can tell whether the file is there", async (_what, leave) => {
  const h = await opened();
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue("cancel");
  const look = vi.spyOn(h.ports.fs, "isThere").mockRejectedValue(new Error("Permission denied"));
  await patiently(leave(h));
  look.mockReturnValue(new Promise(() => undefined));
  await patiently(leave(h));
  expect(ask).toHaveBeenCalledTimes(2);
  expect([h.doc.path(), h.content.getText()]).toEqual([PATH, "base"]);
});

it.each(LEAVING)("asks before %s when the file vanishes while the drive keeps silent", async (_what, leave) => {
  const h = await opened();
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue("cancel");
  answerAfter(h, "never");
  const leaving = leave(h);
  await vi.advanceTimersByTimeAsync(100);
  h.ports.fs.files.delete(PATH);
  await vi.advanceTimersByTimeAsync(200);
  h.ports.fs.emit(PATH);
  await patiently(leaving);
  expect(ask).toHaveBeenCalledOnce();
  expect([h.doc.path(), h.content.getText()]).toEqual([PATH, "base"]);
});

/** Reports the file once more, but reading it fails, and hangs from then on. */
async function failToRead(h: Harness): Promise<void> {
  vi.spyOn(h.ports.fs, "readText")
    .mockRejectedValueOnce(new Error("Input/output error"))
    .mockReturnValue(new Promise(() => undefined));
  h.ports.fs.emit(PATH);
  await settle();
}

it.each(LEAVING)("asks before %s about a file seen missing that then cannot be read", async (_what, leave) => {
  const h = await opened();
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue("cancel");
  deleteFile(h);
  await settle();
  await failToRead(h);
  answerAfter(h, "never");
  await patiently(leave(h));
  expect(ask).toHaveBeenCalledOnce();
  expect([h.doc.path(), h.content.getText()]).toEqual([PATH, "base"]);
});

it("does not take a failed read for the return of the file an autosave waits for", async () => {
  const h = await opened();
  h.ports.dialogs.nextPick = "/p/c.md";
  h.content.type("base and more");
  await vi.advanceTimersByTimeAsync(600);
  deleteFile(h);
  await vi.advanceTimersByTimeAsync(300);
  await failToRead(h);
  answerAfter(h, "never");
  void h.doc.saveAs();
  await vi.advanceTimersByTimeAsync(LONG_MS);
  expect([h.doc.path(), diskText(h, "/p/c.md")]).toEqual(["/p/c.md", "base and more"]);
});

it("asks when the first answer is late and the last one never comes", async () => {
  const h = await opened();
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue("cancel");
  h.ports.fs.files.delete(PATH);
  answerAfter(h, 1100, "never");
  await patiently(h.doc.openRecent(OTHER));
  expect(ask).toHaveBeenCalledOnce();
  expect([h.doc.path(), h.content.getText()]).toEqual([PATH, "base"]);
});

it("counts the text as saved again once the drive says that the file is there after all", async () => {
  const h = await opened();
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue("cancel");
  answerAfter(h, 3500);
  void h.doc.newDocument();
  await vi.advanceTimersByTimeAsync(3400);
  expect([ask.mock.calls.length, h.doc.isDirty()]).toEqual([1, true]);
  await vi.advanceTimersByTimeAsync(LONG_MS);
  expect([h.doc.path(), h.doc.isDirty(), h.doc.savesItself()]).toEqual([PATH, false, true]);
});

it("leaves the document alone that another request has opened meanwhile", async () => {
  const third = "/p/c.md";
  const h = await harness({ [PATH]: "base", [OTHER]: "other", [third]: "third" });
  await openFile(h, PATH);
  const reading = h.ports.fs.gateRead(OTHER);
  void h.doc.openRecent(OTHER);
  await settle();
  await h.doc.openRecent(third);
  h.ports.fs.files.delete(third);
  const look = vi.spyOn(h.ports.fs, "isThere");
  reading.release();
  await settle();
  expect([h.doc.path(), h.doc.isDirty(), look.mock.calls.length]).toEqual([third, false, 0]);
});

it("does not ask again after a slow save once another request has come", async () => {
  const h = await harness({ [OTHER]: "other" });
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue("save");
  h.ports.dialogs.nextPick = PATH;
  h.content.type("one");
  const writing = h.ports.fs.gate(`${PATH}.justpaper-save`);
  void h.doc.newDocument();
  await settle();
  h.content.type("two");
  void h.doc.openRecent(OTHER);
  ask.mockResolvedValue("cancel");
  writing.release();
  await vi.advanceTimersByTimeAsync(LONG_MS);
  expect([ask.mock.calls.length, h.content.getText()]).toEqual([2, "two"]);
});

it.each(LEAVING.flatMap(([what, leave]) => ([1001, "never"] as const).map((delay) => [what, delay, leave] as const)))(
  "asks before %s about a file seen missing, though the next answers take %s ms",
  async (_what, delay, leave) => {
    const h = await opened();
    const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue("cancel");
    answerAfter(h, delay);
    deleteFile(h);
    await settle();
    await patiently(leave(h));
    expect(ask).toHaveBeenCalledOnce();
    expect([h.doc.path(), h.content.getText(), h.doc.isDirty()]).toEqual([PATH, "base", true]);
  },
);

it("keeps counting the text as unsaved when nobody can tell whether the file is back", async () => {
  const h = await opened();
  answerAfter(h, 1001);
  deleteFile(h);
  await vi.advanceTimersByTimeAsync(LONG_MS);
  expect([h.doc.isDirty(), h.doc.savesItself()]).toEqual([true, false]);
});

it("does not ask for a request that another one replaced while the drive kept silent", async () => {
  const h = await opened();
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges");
  answerAfter(h, "never", 0, 0, 0, 0, 0);
  void h.doc.newDocument();
  await settle();
  h.content.type("base and more");
  void h.doc.openRecent(OTHER);
  await vi.advanceTimersByTimeAsync(LONG_MS);
  expect([h.doc.path(), diskText(h), ask.mock.calls.length]).toEqual([OTHER, "base and more", 0]);
});

it("comes to a question when every other answer is late", async () => {
  const h = await opened();
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue("cancel");
  h.ports.fs.files.delete(PATH);
  const look = answerAfter(h, 1100, 0);
  await patiently(h.doc.openRecent(OTHER));
  expect([ask.mock.calls.length, h.doc.path()]).toEqual([1, PATH]);
  expect(look.mock.calls.length).toBeLessThan(5);
});

it("saves elsewhere although the drive stops answering before an autosave is made up for", async () => {
  const h = await opened();
  h.ports.dialogs.nextPick = "/p/c.md";
  h.content.type("base and more");
  await vi.advanceTimersByTimeAsync(600);
  deleteFile(h);
  await vi.advanceTimersByTimeAsync(300);
  answerAfter(h, "never");
  vi.spyOn(h.ports.fs, "readText").mockReturnValue(new Promise(() => undefined));
  await vi.advanceTimersByTimeAsync(LONG_MS);
  void h.doc.saveAs();
  await vi.advanceTimersByTimeAsync(LONG_MS);
  expect([h.doc.path(), diskText(h, "/p/c.md"), h.doc.isDirty()]).toEqual(["/p/c.md", "base and more", false]);
});

it("does not mix up an absence with one from before a save", async () => {
  const h = await harness({ [PATH]: "base" });
  h.ports.fs.failWatch = true;
  await openFile(h, PATH);
  h.ports.fs.files.delete(PATH);
  await h.doc.save();
  await vi.advanceTimersByTimeAsync(900);
  h.ports.fs.files.delete(PATH);
  await vi.advanceTimersByTimeAsync(200);
  expect(h.doc.isDirty()).toBe(false);
});

it("does not read the open file again to leave it", async () => {
  const h = await opened();
  const read = vi.spyOn(h.ports.fs, "readText");
  await h.doc.openRecent(OTHER);
  expect(read.mock.calls).toEqual([[OTHER]]);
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
