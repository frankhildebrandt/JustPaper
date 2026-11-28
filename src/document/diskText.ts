import { toLf } from "../lineEndings";
import type { FileSystemPort } from "./ports";

export type DiskSnapshot = {
  raw: string;
  text: string;
};

/**
 * Reads a file and its LF-normalised text for comparisons with the editor,
 * or undefined when it is missing, unreadable, or too large.
 */
export async function readDiskSnapshot(
  fs: Pick<FileSystemPort, "readText">,
  path: string,
): Promise<DiskSnapshot | undefined> {
  try {
    const raw = await fs.readText(path);
    return { raw, text: toLf(raw) };
  } catch {
    return undefined;
  }
}
