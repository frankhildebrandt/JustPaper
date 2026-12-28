import type { CaretMemory } from "./caretMemory";
import type { Leaving, LeaveRequest } from "./leaving";
import type { WindowPort } from "./ports";

export type QuitPreparation = (request?: LeaveRequest) => Promise<boolean>;

/**
 * Returns a check that lands carets and pending writes and then asks about
 * unsaved changes and about a file that is gone; it resolves to true when the
 * app may quit.
 */
export function createQuitPreparation(carets: CaretMemory, leaving: Leaving): QuitPreparation {
  return async (request = leaving.startRequest()) => {
    carets.persist();
    return leaving.leave(request, async () => () => undefined);
  };
}

export type QuitTask = () => Promise<void>;

/**
 * Runs `prepareToQuit` before the window closes and cancels the close when it
 * says no. Once quitting is approved, runs every task in `quitTasks` in order,
 * and then prepares again for the same request, as a task may take a while.
 * Closing again meanwhile joins the first attempt, so nothing is asked twice.
 * Resolves to the unlisten function.
 */
export function bindCloseGuard(
  window: WindowPort,
  leaving: Leaving,
  prepareToQuit: QuitPreparation,
  quitTasks: ReadonlySet<QuitTask>,
): Promise<() => void> {
  let closing: Promise<boolean> | null = null;
  const mayClose = async (): Promise<boolean> => {
    const request = leaving.startRequest();
    if (!(await prepareToQuit(request))) {
      return false;
    }
    for (const task of quitTasks) {
      await task();
    }
    return prepareToQuit(request);
  };
  return window.onCloseRequested(() => {
    closing ??= mayClose().finally(() => {
      closing = null;
    });
    return closing;
  });
}
