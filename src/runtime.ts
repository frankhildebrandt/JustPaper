/**
 * Returns whether the frontend runs inside the Tauri webview (not a plain browser or test).
 */
export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

/**
 * Returns whether the app runs on macOS, whose menus show shortcuts as symbols.
 */
export function isMac(userAgent: string = typeof navigator !== "undefined" ? navigator.userAgent : ""): boolean {
  return /Macintosh/i.test(userAgent);
}
