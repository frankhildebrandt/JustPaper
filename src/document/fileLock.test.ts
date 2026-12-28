import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createFileLock, MAX_LOCK_WAIT_MS } from "./fileLock";

type Request = LockManager["request"];

/** Lock manager that answers every request with `request`. */
const lockManager = (
  request: (name: string, options: LockOptions, task: () => Promise<unknown>) => Promise<unknown>,
): LockManager => ({ request: request as Request, query: async () => ({}) });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("runs a task under a lock named after the file", async () => {
  const names: string[] = [];
  const lock = createFileLock(
    lockManager((name, _options, task) => {
      names.push(name);
      return task();
    }),
  );
  expect(await lock.run("/p/a.md", async () => "done")).toBe("done");
  expect(names).toEqual(["justpaper:file:/p/a.md"]);
  expect(vi.getTimerCount()).toBe(0);
});

it("runs a task once and passes on its error", async () => {
  const lock = createFileLock(lockManager((_name, _options, task) => task()));
  const task = vi.fn().mockRejectedValue(new Error("disk full"));
  await expect(lock.run("/p/a.md", task)).rejects.toThrow("disk full");
  expect(task).toHaveBeenCalledTimes(1);
});

it("goes on without a lock that is never freed", async () => {
  const lock = createFileLock(
    lockManager(
      (_name, { signal }) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener("abort", () => reject(signal.reason));
        }),
    ),
  );
  const task = vi.fn().mockResolvedValue("done");
  const running = lock.run("/p/a.md", task);
  await vi.advanceTimersByTimeAsync(MAX_LOCK_WAIT_MS - 1);
  expect(task).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(await running).toBe("done");
});

it.each([
  ["missing", undefined],
  ["refused", lockManager(() => Promise.reject(new Error("SecurityError")))],
])("goes on without locks that are %s", async (_reason, locks) => {
  expect(await createFileLock(locks).run("/p/a.md", async () => "done")).toBe("done");
});
