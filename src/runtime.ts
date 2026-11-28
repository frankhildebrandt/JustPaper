/**
 * Returns whether the frontend runs inside the Tauri webview (not a plain browser or test).
 */
export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}
