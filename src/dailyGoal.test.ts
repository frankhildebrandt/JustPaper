// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { bindDailyGoal } from "./dailyGoal";
import { bindSettings } from "./settings";
import { writingSection } from "./settingsPage/sections";
import { bindStatusBar } from "./statusBar";
import { DAILY_WORDS_KEY, dailyGoalLabel, wordsToday } from "./writing/dailyWords";

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 27, 23, 58) });
});

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

/** One window with a status line and an editor that reports typed words. */
function openWindow() {
  const root = document.createElement("div");
  const status = bindStatusBar(root, {} as Parameters<typeof bindStatusBar>[1]);
  let write = (_words: number): void => {};
  bindDailyGoal(
    {
      onWordsTyped: (listener) => {
        write = listener;
        return () => {};
      },
    },
    status.refreshDailyGoal,
  );
  status.setDailyGoal(500);
  return { status, write: (words: number) => write(words), goal: () => root.querySelector(".status-goal")!.textContent };
}

it("adds up two windows and shows the sum in both", () => {
  const [first, second] = [openWindow(), openWindow()];
  first.write(10);
  second.write(5);
  first.write(2);
  expect(wordsToday()).toBe(17);
  window.dispatchEvent(new StorageEvent("storage", { key: DAILY_WORDS_KEY }));
  expect(second.goal()).toBe("17 / 500 heute");
});

it("never falls below zero", () => {
  const { write } = openWindow();
  write(3);
  write(-8);
  write(4);
  expect(wordsToday()).toBe(4);
});

it("starts over at midnight while the app keeps running", () => {
  const { write, goal } = openWindow();
  write(600);
  expect(goal()).toBe("600 / 500 heute ✓");
  vi.advanceTimersByTime(3 * 60_000);
  expect(goal()).toBe("0 / 500 heute");
  write(1);
  expect(wordsToday()).toBe(1);
});

it("shows nothing without a goal and survives broken storage", () => {
  const { status, goal } = openWindow();
  status.setDailyGoal(0);
  expect(goal()).toBe("");
  for (const broken of ["{", "7", "null", '{"day":"x"}', '{"day":"Sun Dec 27 2026","words":"9"}']) {
    localStorage.setItem(DAILY_WORDS_KEY, broken);
    expect(wordsToday()).toBe(0);
  }
  expect(dailyGoalLabel(1250, 2000)).toBe("1.250 / 2.000 heute");
});

it("offers the goal on the settings page and keeps it", () => {
  const settings = bindSettings(() => {}, {});
  expect(settings.get().dailyGoal).toBe(0);
  const field = writingSection(settings)
    .groups.flatMap(({ fields }) => fields)
    .find(({ id }) => id === "daily-goal");
  if (field?.kind !== "choice") throw new Error("missing daily goal");
  expect(field.options.map(({ text }) => text)).toEqual(["Aus", "250", "500", "1.000", "2.000"]);
  field.select("500");
  expect(bindSettings(() => {}, {}).get().dailyGoal).toBe(500);
});
