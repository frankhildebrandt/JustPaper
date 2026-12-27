import type { CaretMemory } from "./caretMemory";
import type { WindowPort } from "./ports";
import type { Saving } from "./saving";

/**
 * Returns a check that lands carets and pending writes and then asks about
 * unsaved changes; it resolves to true when the app may quit.
 */
export function createQuitPreparation(
  carets: CaretMemory,
  saving: Saving,
  noticeMissing: () => Promise<void>,
): () => Promise<boolean> {
  return async () => {
    carets.persist();
    await noticeMissing();
    await saving.flushPending();
    return saving.confirmProceed();
  };
}

export type QuitTask = () => Promise<void>;

/**
 * Runs `prepareToQuit` before the window closes and cancels the close when it
 * says no. Once quitting is approved, runs every task in `quitTasks` in order.
 * Resolves to the unlisten function.
 */
export function bindCloseGuard(
  window: WindowPort,
  prepareToQuit: () => Promise<boolean>,
  quitTasks: ReadonlySet<QuitTask>,
): Promise<() => void> {
  return window.onCloseRequested(async () => {
    if (!(await prepareToQuit())) {
      return false;
    }
    for (const task of quitTasks) {
      await task();
    }
    return true;
  });
}
