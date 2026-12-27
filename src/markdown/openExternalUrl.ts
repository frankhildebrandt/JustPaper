import { openUrl } from "@tauri-apps/plugin-opener";
import { isTauriRuntime } from "../runtime";

/**
 * Opens an http(s) URL in the system browser.
 */
export async function openExternalUrl(href: string): Promise<void> {
  if (!href.startsWith("https://") && !href.startsWith("http://")) {
    return;
  }
  if (isTauriRuntime()) {
    await openUrl(href);
    return;
  }
  window.open(href, "_blank", "noopener,noreferrer");
}
