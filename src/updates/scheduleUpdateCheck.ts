import { isTauriRuntime } from "../runtime";
import { offerUpdate } from "./offerUpdate";
import { createTauriUpdatePorts } from "./tauriUpdatePorts";

const UPDATE_CHECK_DELAY_MS = 5_000;

/**
 * Checks for an update shortly after startup, so launching stays instant.
 */
export function scheduleUpdateCheck(prepareToQuit: () => Promise<boolean>): void {
  if (!isTauriRuntime()) {
    return;
  }
  setTimeout(() => {
    void offerUpdate(createTauriUpdatePorts(prepareToQuit));
  }, UPDATE_CHECK_DELAY_MS);
}
