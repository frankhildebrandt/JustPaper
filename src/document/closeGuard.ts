import type { CaretMemory } from "./caretMemory";
import type { WindowPort } from "./ports";
import type { Saving } from "./saving";

/**
 * Lands carets and pending writes before the window closes and lets the user
 * cancel when unsaved changes remain. Resolves to the unlisten function.
 */
export function bindCloseGuard(
  window: WindowPort,
  carets: CaretMemory,
  saving: Saving,
): Promise<() => void> {
  return window.onCloseRequested(async () => {
    carets.capture();
    await carets.flush();
    carets.persist();
    await saving.flushPending();
    return saving.confirmProceed();
  });
}
