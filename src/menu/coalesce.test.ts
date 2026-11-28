import { describe, expect, it } from "vitest";
import { coalesce } from "./coalesce";

describe("coalesce", () => {
  it("never overlaps runs and folds bursts into one follow-up run", async () => {
    let active = 0;
    let maxActive = 0;
    let runs = 0;
    const run = coalesce(async () => {
      active += 1;
      runs += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 1));
      active -= 1;
    });
    await Promise.all([run(), run(), run(), run()]);
    expect(maxActive).toBe(1);
    expect(runs).toBe(2);
  });

  it("keeps running after a failed run", async () => {
    let runs = 0;
    const run = coalesce(async () => {
      runs += 1;
      throw new Error("menu failed");
    });
    await run();
    await run();
    expect(runs).toBe(2);
  });
});
