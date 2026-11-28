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
): () => Promise<boolean> {
  return async () => {
    carets.capture();
    await carets.flush();
    carets.persist();
    await saving.flushPending();
    return saving.confirmProceed();
  };
}

/**
 * Runs `prepareToQuit` before the window closes and cancels the close when it
 * says no. Resolves to the unlisten function.
 */
export function bindCloseGuard(
  window: WindowPort,
  prepareToQuit: () => Promise<boolean>,
): Promise<() => void> {
  return window.onCloseRequested(prepareToQuit);
}
