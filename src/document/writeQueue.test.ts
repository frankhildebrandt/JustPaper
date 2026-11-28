import { describe, expect, it } from "vitest";
import { createWriteQueue } from "./writeQueue";

describe("createWriteQueue", () => {
  it("runs tasks one after another in submission order", async () => {
    const queue = createWriteQueue();
    const order: string[] = [];
    let releaseFirst = (): void => undefined;
    const first = queue.run(
      () =>
        new Promise<void>((resolve) => {
          releaseFirst = () => {
            order.push("first");
            resolve();
          };
        }),
    );
    const second = queue.run(async () => {
      order.push("second");
    });
    await Promise.resolve();
    expect(order).toEqual([]);
    releaseFirst();
    await Promise.all([first, second]);
    expect(order).toEqual(["first", "second"]);
  });

  it("resolves idle only after every queued task settled, failures included", async () => {
    const queue = createWriteQueue();
    let done = false;
    void queue.run(async () => {
      throw new Error("disk full");
    }).catch(() => undefined);
    void queue.run(async () => {
      done = true;
    });
    await queue.idle();
    expect(done).toBe(true);
  });
});
