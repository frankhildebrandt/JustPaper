import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { harness, openFile, settle, type Harness } from "./harness.testkit";

const PATH = "/p/a.md";
const NEXT = "/p/b.md";
const LONG_MS = 5_000;

/** Closes the window and does `meanwhile` while a slow quit task runs. */
async function closeDuring(
  h: Harness,
  meanwhile: () => unknown = () => undefined,
): Promise<{ closed: boolean; tasks: number }> {
  let finish = (): void => undefined;
  const task = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
  const removeTask = h.doc.addQuitTask(task);
  const closing = h.ports.close();
  await settle();
  await meanwhile();
  finish();
  await vi.advanceTimersByTimeAsync(LONG_MS);
  const closed = await closing;
  removeTask();
  return { closed, tasks: task.mock.calls.length };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it.each(["cancel", "discard"] as const)("asks about a draft typed while an update installs (%s)", async (answer) => {
  const h = await harness({});
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue(answer);
  expect(await closeDuring(h, () => h.content.type("draft"))).toEqual({ closed: answer === "discard", tasks: 1 });
  expect(ask).toHaveBeenCalledOnce();
});

it("saves text typed into a file while an update installs", async () => {
  const h = await harness({ [PATH]: "base" });
  await openFile(h, PATH);
  expect((await closeDuring(h, () => h.content.type("base and more"))).closed).toBe(true);
  expect(h.ports.fs.files.get(PATH)?.text).toBe("base and more");
});

it("asks again only when the text given up has changed", async () => {
  const h = await harness({});
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue("discard");
  h.content.type("draft");
  expect((await closeDuring(h)).closed).toBe(true);
  expect(ask).toHaveBeenCalledTimes(1);
  expect((await closeDuring(h, () => h.content.type("draft and more"))).closed).toBe(true);
  expect(ask).toHaveBeenCalledTimes(3);
});

it.each(["cancel", "discard"] as const)("asks about a file that is deleted while an update installs (%s)", async (answer) => {
  const h = await harness({ [PATH]: "base" });
  await openFile(h, PATH);
  h.ports.dialogs.missingChoice = answer;
  const { closed } = await closeDuring(h, () => h.ports.fs.files.delete(PATH));
  expect([closed, h.ports.dialogs.missingAsked]).toEqual([answer === "discard", ["a.md"]]);
});

it("asks only once about a deleted file that was given up before an update installs", async () => {
  const h = await harness({ [PATH]: "base" });
  await openFile(h, PATH);
  const look = vi.spyOn(h.ports.fs, "isThere");
  h.ports.fs.files.delete(PATH);
  const task = vi.fn(async () => undefined);
  h.doc.addQuitTask(task);
  const closing = h.ports.close();
  await vi.advanceTimersByTimeAsync(LONG_MS);
  expect([await closing, h.ports.dialogs.missingAsked, task.mock.calls.length]).toEqual([true, ["a.md"], 1]);
  expect(look.mock.calls.length).toBeLessThanOrEqual(10);
});

it("stays open, without a question, when another file is opened while an update installs", async () => {
  const h = await harness({ [PATH]: "base", [NEXT]: "next" });
  await openFile(h, PATH);
  const { closed } = await closeDuring(h, async () => {
    await h.doc.openRecent(NEXT);
    h.ports.fs.files.delete(NEXT);
  });
  expect([closed, h.doc.path(), h.ports.dialogs.missingAsked]).toEqual([false, NEXT, []]);
});
