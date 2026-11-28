import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHECK_INTERVAL_MS,
  STARTUP_DELAY_MS,
  TICK_MS,
  bindUpdateSchedule,
} from "./updateSchedule";

describe("bindUpdateSchedule", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function counter() {
    let runs = 0;
    return { run: () => void (runs += 1), runs: () => runs };
  }

  it("checks shortly after startup, not during it", () => {
    const c = counter();
    bindUpdateSchedule(c.run).setEnabled(true);
    vi.advanceTimersByTime(STARTUP_DELAY_MS - 1);
    expect(c.runs()).toBe(0);
    vi.advanceTimersByTime(1);
    expect(c.runs()).toBe(1);
  });

  it("checks again on the first tick after the interval has passed", () => {
    const c = counter();
    bindUpdateSchedule(c.run).setEnabled(true);
    vi.advanceTimersByTime(STARTUP_DELAY_MS + CHECK_INTERVAL_MS);
    expect(c.runs()).toBe(1);
    vi.advanceTimersByTime(TICK_MS);
    expect(c.runs()).toBe(2);
  });

  it("catches up after the computer slept through the interval", () => {
    const c = counter();
    bindUpdateSchedule(c.run).setEnabled(true);
    vi.advanceTimersByTime(STARTUP_DELAY_MS);
    vi.setSystemTime(Date.now() + 2 * CHECK_INTERVAL_MS);
    vi.advanceTimersByTime(TICK_MS);
    expect(c.runs()).toBe(2);
  });

  it("never checks while disabled", () => {
    const c = counter();
    const schedule = bindUpdateSchedule(c.run);
    schedule.setEnabled(true);
    schedule.setEnabled(false);
    vi.advanceTimersByTime(2 * CHECK_INTERVAL_MS);
    expect(c.runs()).toBe(0);
  });

  it("does not re-check when re-enabled within the interval", () => {
    const c = counter();
    const schedule = bindUpdateSchedule(c.run);
    schedule.setEnabled(true);
    vi.advanceTimersByTime(STARTUP_DELAY_MS);
    schedule.setEnabled(false);
    schedule.setEnabled(true);
    vi.advanceTimersByTime(STARTUP_DELAY_MS);
    expect(c.runs()).toBe(1);
  });

  it("ignores repeated enables", () => {
    const c = counter();
    const schedule = bindUpdateSchedule(c.run);
    schedule.setEnabled(true);
    schedule.setEnabled(true);
    vi.advanceTimersByTime(STARTUP_DELAY_MS);
    expect(c.runs()).toBe(1);
  });
});
