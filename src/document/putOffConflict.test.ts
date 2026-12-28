import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AUTOSAVE_MS, harness, openFile, settle, type Harness } from "./harness.testkit";
import type { ConflictChoice } from "./ports";

const PATH = "/p/a.md";
const NEXT = "/p/b.md";

const diskText = (h: Harness, path = PATH): string | undefined => h.ports.fs.files.get(path)?.text;
const questions = (h: Harness): number => h.ports.dialogs.conflictsAsked.length;

/** Types `text` and pauses long enough for an autosave. */
async function typeAndPause(h: Harness, text: string): Promise<void> {
  h.content.type(text);
  await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
}

/** Another program writes `text`, which the watcher reports. */
async function changeOutside(h: Harness, text: string): Promise<void> {
  h.ports.fs.files.get(PATH)!.text = text;
  h.ports.fs.emit(PATH);
  await settle();
}

/** Opens the file, types "mine" and has another program write "external". */
async function diverged(): Promise<Harness> {
  const h = await harness({ [PATH]: "base", [NEXT]: "next" });
  await openFile(h, PATH);
  h.ports.dialogs.conflictChoice = "cancel";
  h.content.type("mine");
  await changeOutside(h, "external");
  return h;
}

/** Leaves every conflict question open until the returned function answers it. */
function holdQuestion(h: Harness): (choice: ConflictChoice) => void {
  let answer: (choice: ConflictChoice) => void = () => undefined;
  vi.spyOn(h.ports.dialogs, "askReloadExternalChange").mockImplementation((name) => {
    h.ports.dialogs.conflictsAsked.push(name);
    return new Promise((resolve) => {
      answer = resolve;
    });
  });
  return (choice) => answer(choice);
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("stays quiet at every typing pause and event, and writes nothing", async () => {
  const h = await diverged();
  await typeAndPause(h, "mine 1");
  await typeAndPause(h, "mine 2");
  await changeOutside(h, "external");
  await typeAndPause(h, "mine 3");
  expect([questions(h), h.ports.fs.writes, diskText(h)]).toEqual([1, [], "external"]);
  expect([h.content.getText(), h.doc.isDirty(), h.doc.savesItself()]).toEqual(["mine 3", true, false]);
});

it.each([
  { choice: "keep", text: "mine 1" },
  { choice: "reload", text: "external" },
] as const)("asks on the next save and autosaves again after the answer $choice", async ({ choice, text }) => {
  const h = await diverged();
  await typeAndPause(h, "mine 1");
  h.ports.dialogs.conflictChoice = choice;
  expect(await h.doc.save()).toBe(true);
  expect([questions(h), diskText(h), h.content.getText()]).toEqual([2, text, text]);
  await typeAndPause(h, "more");
  expect([questions(h), diskText(h), h.doc.savesItself()]).toEqual([2, "more", true]);
});

it("stays quiet again when a save is put off as well", async () => {
  const h = await diverged();
  expect(await h.doc.save()).toBe(false);
  await typeAndPause(h, "mine 1");
  expect([questions(h), diskText(h)]).toEqual([2, "external"]);
});

it.each([
  ["closing", (h: Harness) => h.ports.close()],
  ["restarting", (h: Harness) => h.doc.prepareToQuit()],
  ["opening", (h: Harness) => h.doc.openRecent(NEXT)],
  ["a new document", (h: Harness) => h.doc.newDocument()],
])("asks when the text is left with an autosave due (%s)", async (_way, leave) => {
  const h = await diverged();
  await typeAndPause(h, "mine 1");
  h.content.type("mine 2");
  const askSave = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue("save");
  await leave(h);
  expect([askSave.mock.calls.length, questions(h)]).toEqual([1, 2]);
  expect([h.doc.path(), h.content.getText(), diskText(h)]).toEqual([PATH, "mine 2", "external"]);
});

it("asks once about a new change from outside", async () => {
  const h = await diverged();
  await changeOutside(h, "newer");
  await typeAndPause(h, "mine 1");
  await changeOutside(h, "newer");
  expect([questions(h), diskText(h), h.content.getText()]).toEqual([2, "newer", "mine 1"]);
});

it("asks once although autosaves were due and the file changed while the question was open", async () => {
  const h = await harness({ [PATH]: "base" });
  await openFile(h, PATH);
  const answer = holdQuestion(h);
  h.ports.fs.files.get(PATH)!.text = "external";
  await typeAndPause(h, "mine");
  await typeAndPause(h, "mine 1");
  await changeOutside(h, "newer");
  h.content.type("mine 2");
  answer("cancel");
  await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
  expect([questions(h), h.ports.fs.writes, diskText(h)]).toEqual([1, [], "newer"]);
  expect([h.content.getText(), h.doc.savesItself()]).toEqual(["mine 2", false]);
});

it("autosaves again once the last saved version is back on disk", async () => {
  const h = await diverged();
  await changeOutside(h, "base");
  await typeAndPause(h, "mine 1");
  expect([questions(h), diskText(h), h.doc.savesItself()]).toEqual([1, "mine 1", true]);
});

it("asks when the version put off returns after the last saved one", async () => {
  const h = await diverged();
  await changeOutside(h, "base");
  await changeOutside(h, "external");
  expect([questions(h), diskText(h), h.content.getText()]).toEqual([2, "external", "mine"]);
});

it("asks again when keeping the own text could not be written", async () => {
  const h = await diverged();
  h.ports.dialogs.conflictChoice = "keep";
  vi.spyOn(h.ports.fs, "writeText").mockRejectedValueOnce(new Error("disk full"));
  expect(await h.doc.save()).toBe(false);
  await typeAndPause(h, "mine 1");
  expect([questions(h), diskText(h)]).toEqual([3, "mine 1"]);
});

it("stays quiet after the file is renamed", async () => {
  const h = await diverged();
  expect(await h.doc.rename("c")).toBe(true);
  await typeAndPause(h, "mine 1");
  expect([questions(h), diskText(h, "/p/c.md")]).toEqual([1, "external"]);
});

it("starts afresh with another document", async () => {
  const h = await diverged();
  h.ports.dialogs.saveChoice = "discard";
  await h.doc.openRecent(NEXT);
  h.ports.fs.files.get(NEXT)!.text = "external";
  await typeAndPause(h, "next and more");
  expect([h.ports.dialogs.conflictsAsked, diskText(h, NEXT)]).toEqual([["a.md", "b.md"], "external"]);
});
