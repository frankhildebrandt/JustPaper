import { isTauriRuntime } from "../runtime";
import { createBrowserPorts } from "./browserPorts";
import type { DocumentPorts } from "./ports";
import { createTauriPorts } from "./tauriPorts";

/**
 * Returns Tauri-backed ports inside the app and inert ones in a plain browser.
 */
export function createDefaultPorts(): DocumentPorts {
  return isTauriRuntime() ? createTauriPorts() : createBrowserPorts();
}
