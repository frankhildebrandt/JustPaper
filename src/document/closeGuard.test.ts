import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { harness, openFile, settle, type Harness } from "./harness.testkit";

const PATH = "/p/a.md";

/** Closes the window and types `text` while a slow quit task runs. */
async function closeAndType(h: Harness, text?: string): Promise<{ closed: boolean; tasks: number }> {
  let finish = (): void => undefined;
  const task = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
  const removeTask = h.doc.addQuitTask(task);
  const closing = h.ports.close();
  await settle();
  if (text !== undefined) {
    h.content.type(text);
  }
  finish();
  const closed = await closing;
  removeTask();
  return { closed, tasks: task.mock.calls.length };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it.each(["cancel", "discard"] as const)("asks about a draft typed while an update installs (%s)", async (answer) => {
  const h = await harness({});
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue(answer);
  expect(await closeAndType(h, "draft")).toEqual({ closed: answer === "discard", tasks: 1 });
  expect(ask).toHaveBeenCalledOnce();
});

it("saves text typed into a file while an update installs", async () => {
  const h = await harness({ [PATH]: "base" });
  await openFile(h, PATH);
  expect((await closeAndType(h, "base and more")).closed).toBe(true);
  expect(h.ports.fs.files.get(PATH)?.text).toBe("base and more");
});

it("asks again only when the text given up has changed", async () => {
  const h = await harness({});
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue("discard");
  h.content.type("draft");
  expect((await closeAndType(h)).closed).toBe(true);
  expect(ask).toHaveBeenCalledTimes(1);
  expect((await closeAndType(h, "draft and more")).closed).toBe(true);
  expect(ask).toHaveBeenCalledTimes(3);
});
