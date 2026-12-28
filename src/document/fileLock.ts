import type { FileLockPort } from "./ports";

export const MAX_LOCK_WAIT_MS = 10_000;

/**
 * Locks files between windows through the Web Locks API, which all windows
 * share and which frees the locks of a window that closes, reloads, or crashes.
 * Saving goes on without the lock when there is none to get or when another
 * window has not freed it in time, for example on a drive that hangs.
 */
export function createFileLock(locks: LockManager | undefined): FileLockPort {
  return {
    run: async (path, task) => {
      if (locks === undefined) {
        return task();
      }
      let isStarted = false;
      const waiting = new AbortController();
      const timer = setTimeout(() => waiting.abort(), MAX_LOCK_WAIT_MS);
      try {
        return await locks.request(`justpaper:file:${path}`, { signal: waiting.signal }, () => {
          isStarted = true;
          clearTimeout(timer);
          return task();
        });
      } catch (error) {
        if (isStarted) {
          throw error;
        }
        return task();
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
