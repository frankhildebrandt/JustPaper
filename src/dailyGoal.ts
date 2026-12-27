import type { PaperEditor } from "./markdown/editor";
import { addWordsToday, DAILY_WORDS_KEY } from "./writing/dailyWords";

const DAY_CHECK_MS = 60_000;

/**
 * Counts the words written in this window towards the day. `refresh` redraws
 * the goal after another window wrote and, within a minute, after midnight.
 */
export function bindDailyGoal(editor: Pick<PaperEditor, "onWordsTyped">, refresh: () => void): void {
  editor.onWordsTyped((delta) => {
    addWordsToday(delta);
    refresh();
  });
  window.addEventListener("storage", ({ key }) => {
    if (key === DAILY_WORDS_KEY) {
      refresh();
    }
  });
  window.setInterval(refresh, DAY_CHECK_MS);
}
