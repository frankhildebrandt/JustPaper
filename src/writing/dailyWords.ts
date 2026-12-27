export const DAILY_WORDS_KEY = "justpaper.dailyWords";

/** Names the local calendar day of `time`, so a new day starts at midnight. */
export function localDay(time: number): string {
  return new Date(time).toDateString();
}

/** The words written by hand today, in every window. */
export function wordsToday(): number {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(DAILY_WORDS_KEY) ?? "null");
    return isDailyWords(saved) && saved.day === localDay(Date.now()) ? saved.words : 0;
  } catch {
    return 0;
  }
}

/**
 * Adds `delta` to what is stored right now, so windows add up instead of
 * overwriting each other. The count never falls below zero.
 */
export function addWordsToday(delta: number): void {
  const words = Math.max(0, wordsToday() + delta);
  try {
    localStorage.setItem(DAILY_WORDS_KEY, JSON.stringify({ day: localDay(Date.now()), words }));
  } catch {
    // Counting is best-effort in restricted/private WebViews.
  }
}

/** "312 / 500 heute", with a check mark once the goal is reached. */
export function dailyGoalLabel(words: number, goal: number): string {
  if (goal === 0) {
    return "";
  }
  const progress = `${words.toLocaleString("de-DE")} / ${goal.toLocaleString("de-DE")} heute`;
  return words >= goal ? `${progress} ✓` : progress;
}

function isDailyWords(value: unknown): value is { day: string; words: number } {
  return (
    typeof value === "object" &&
    value !== null &&
    "day" in value &&
    "words" in value &&
    Number.isFinite(value.words)
  );
}
