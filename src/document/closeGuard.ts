import type { CaretMemory } from "./caretMemory";
import type { Leaving } from "./leaving";
import type { WindowPort } from "./ports";

/**
 * Returns a check that lands carets and pending writes and then asks about
 * unsaved changes and about a file that is gone; it resolves to true when the
 * app may quit.
 */
export function createQuitPreparation(
  carets: CaretMemory,
  leaving: Leaving,
): () => Promise<boolean> {
  return async () => {
    carets.persist();
    return leaving.release(leaving.startRequest());
  };
}

export type QuitTask = () => Promise<void>;

/**
 * Runs `prepareToQuit` before the window closes and cancels the close when it
 * says no. Once quitting is approved, runs every task in `quitTasks` in order;
 * text changed meanwhile, as `revision` tells, needs an approval of its own.
 * Closing again meanwhile joins the first attempt, so nothing is asked twice.
 * Resolves to the unlisten function.
 */
export function bindCloseGuard(
  window: WindowPort,
  prepareToQuit: () => Promise<boolean>,
  revision: () => number,
  quitTasks: ReadonlySet<QuitTask>,
): Promise<() => void> {
  let closing: Promise<boolean> | null = null;
  const mayClose = async (): Promise<boolean> => {
    if (!(await prepareToQuit())) {
      return false;
    }
    const approved = revision();
    for (const task of quitTasks) {
      await task();
    }
    return revision() === approved || prepareToQuit();
  };
  return window.onCloseRequested(() => {
    closing ??= mayClose().finally(() => {
      closing = null;
    });
    return closing;
  });
}
