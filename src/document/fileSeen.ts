import type { FileSystemPort } from "./ports";

export const LOOK_FOR_MS = 1000;
const LOOK_AGAIN_MS = 100;

export const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Looks for the file at `path` for a second at most, as some programs delete or
 * move it to save it anew. No answer counts as not seen.
 */
export async function isFileSeen(
  fs: Pick<FileSystemPort, "isThere">,
  path: string,
): Promise<boolean> {
  let isOver = false;
  const look = async (): Promise<boolean> => {
    while (!isOver) {
      if (await fs.isThere(path).catch(() => false)) {
        return true;
      }
      await pause(LOOK_AGAIN_MS);
    }
    return false;
  };
  const isSeen = await Promise.race([look(), pause(LOOK_FOR_MS)]);
  isOver = true;
  return isSeen === true;
}
