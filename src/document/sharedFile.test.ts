import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  anotherWindow,
  AUTOSAVE_MS,
  harness,
  openFile,
  settle,
  type Harness,
} from "./harness.testkit";
import type { ConflictChoice } from "./ports";

const PATH = "/p/a.md";

const diskText = (h: Harness, path = PATH): string | undefined => h.ports.fs.files.get(path)?.text;

/** Opens one file in two windows, which put off every conflict. */
async function twoWindows(): Promise<[Harness, Harness]> {
  const first = await harness({ [PATH]: "base" });
  const second = await anotherWindow(first);
  for (const window of [first, second]) {
    window.ports.dialogs.conflictChoice = "cancel";
    await openFile(window, PATH);
  }
  await settle();
  return [first, second];
}

/** Starts `step` and holds it right after it has read the file. */
async function holdAfterReading(
  h: Harness,
  step: () => Promise<boolean>,
  path = PATH,
): Promise<{ finish: () => Promise<boolean> }> {
  const gate = h.ports.fs.gateRead(path);
  const result = step();
  await settle();
  return {
    finish: () => {
      gate.release();
      return result;
    },
  };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("asks in the second window when both save at the same time", async () => {
  const [first, second] = await twoWindows();
  first.content.type("first");
  second.content.type("second");
  const saving = await holdAfterReading(first, () => first.doc.save());
  const savingSecond = second.doc.save();
  await settle();
  expect(await saving.finish()).toBe(true);
  expect(await savingSecond).toBe(false);
  expect([diskText(first), second.content.getText()]).toEqual(["first", "second"]);
  expect(second.ports.dialogs.conflictsAsked).toContain("a.md");
});

it("asks in the second window when it saves during an autosave of the first", async () => {
  const [first, second] = await twoWindows();
  first.content.type("first");
  const autosave = first.ports.fs.gateRead(PATH);
  await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
  second.content.type("second");
  const savingSecond = second.doc.save();
  await settle();
  autosave.release();
  expect(await savingSecond).toBe(false);
  expect([diskText(first), second.content.getText()]).toEqual(["first", "second"]);
  expect(second.ports.dialogs.conflictsAsked).toContain("a.md");
});

it("autosaves in turn and shows the saved text in the window without changes", async () => {
  const [first, second] = await twoWindows();
  first.content.type("first");
  await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
  expect(second.content.getText()).toBe("first");
  second.content.type("first and second");
  await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
  expect([diskText(first), first.content.getText()]).toEqual(["first and second", "first and second"]);
  expect([first, second].flatMap((window) => window.ports.dialogs.conflictsAsked)).toEqual([]);
});

it("saves in one window while the other one waits for an answer", async () => {
  const [first, second] = await twoWindows();
  let answer: (choice: ConflictChoice) => void = () => undefined;
  vi.spyOn(second.ports.dialogs, "askReloadExternalChange").mockImplementation(
    () => new Promise((resolve) => (answer = resolve)),
  );
  second.content.type("second");
  first.content.type("first");
  expect(await first.doc.save()).toBe(true);
  const savingSecond = second.doc.save();
  await settle();
  first.content.type("first and more");
  expect(await first.doc.save()).toBe(true);
  expect(diskText(first)).toBe("first and more");
  answer("keep");
  expect(await savingSecond).toBe(true);
  await settle();
  expect([diskText(first), first.content.getText()]).toEqual(["second", "second"]);
});

it("saves in one window after a save failed in the other one", async () => {
  const [first, second] = await twoWindows();
  first.content.type("first");
  second.content.type("second");
  const write = vi.spyOn(first.ports.fs, "writeText").mockRejectedValueOnce(new Error("disk full"));
  const saving = await holdAfterReading(first, () => first.doc.save());
  const savingSecond = second.doc.save();
  await settle();
  expect(await saving.finish()).toBe(false);
  expect(await savingSecond).toBe(true);
  expect([write.mock.calls.length, diskText(first)]).toEqual([2, "second"]);
});

it("keeps what another window saves while a new chapter is added to the Typst document", async () => {
  const main = "/p/main.typ";
  const first = await harness({ [main]: "= Title" });
  const second = await anotherWindow(first);
  second.ports.dialogs.conflictChoice = "cancel";
  first.ports.dialogs.nextPick = main;
  await first.doc.openTypstDocument();
  await first.doc.newDocument();
  await openFile(second, main);
  first.content.type("chapter");
  second.content.type("= Better title");
  const naming = await holdAfterReading(first, () => first.doc.rename("chapter"), main);
  const savingSecond = second.doc.save();
  await settle();
  expect(await naming.finish()).toBe(true);
  expect(await savingSecond).toBe(false);
  expect(diskText(first, main)).toContain('#include "chapter.typ"');
  expect(second.content.getText()).toBe("= Better title");
  expect(second.ports.dialogs.conflictsAsked).toContain("main.typ");
});
