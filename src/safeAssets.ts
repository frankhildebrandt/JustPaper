import { extensionOf } from "./projectPath";

/**
 * Asset types that the OS hands to a viewer, never to an interpreter or installer.
 * Keep in sync with the `opener:allow-open-path` scope in
 * `src-tauri/capabilities/default.json` (enforced by `tauriSecurity.test.ts`).
 */
export const VIEWABLE_ASSET_EXTENSIONS: readonly string[] = [
  "pdf",
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "heic",
  "tif",
  "tiff",
  "bmp",
  "mp3",
  "m4a",
  "wav",
  "flac",
  "ogg",
  "mp4",
  "m4v",
  "mov",
  "webm",
  "csv",
  "rtf",
  "epub",
  "docx",
  "xlsx",
  "pptx",
  "odt",
  "ods",
  "odp",
];

const VIEWABLE = new Set(VIEWABLE_ASSET_EXTENSIONS);

/**
 * Returns whether `path` may be opened with the system default application.
 * Anything not on the viewer allowlist (scripts, apps, installers, HTML, SVG)
 * is refused because a shared project must not be able to run code on click.
 */
export function isViewableAsset(path: string): boolean {
  return VIEWABLE.has(extensionOf(path));
}
