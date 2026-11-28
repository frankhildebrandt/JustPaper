import { parseRecentFiles, serializeRecentFiles } from "../recentFiles";
import {
  parseStoredSession,
  serializeStoredSession,
  type StoredSession,
} from "../storedSession";
import type { KeyValueStore } from "./ports";

const RECENT_STORAGE_KEY = "justpaper.recentFiles";
const PROJECT_STORAGE_KEY = "justpaper.project";

/**
 * Reads `key`, treating storage errors (private mode, quota) as missing data.
 */
function readKey(storage: KeyValueStore, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Writes `key` best-effort; persistence must never break file I/O.
 */
function writeKey(storage: KeyValueStore, key: string, value: string): void {
  try {
    storage.setItem(key, value);
  } catch {
    return;
  }
}

/**
 * Returns the remembered recent files, or none when storage is unreadable.
 */
export function loadRecents(storage: KeyValueStore): string[] {
  return parseRecentFiles(readKey(storage, RECENT_STORAGE_KEY));
}

/**
 * Persists the recent files list.
 */
export function saveRecents(storage: KeyValueStore, recents: string[]): void {
  writeKey(storage, RECENT_STORAGE_KEY, serializeRecentFiles(recents));
}

/**
 * Returns the last project, file, and caret snapshot, or null when absent or corrupt.
 */
export function loadStoredSession(storage: KeyValueStore): StoredSession | null {
  return parseStoredSession(readKey(storage, PROJECT_STORAGE_KEY));
}

/**
 * Persists the project, file, and caret snapshot.
 */
export function saveStoredSession(
  storage: KeyValueStore,
  snapshot: StoredSession,
): void {
  writeKey(storage, PROJECT_STORAGE_KEY, serializeStoredSession(snapshot));
}
