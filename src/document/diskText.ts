import { toLf } from "../lineEndings";
import { DocumentMissingError } from "./errors";
import type { FileSystemPort } from "./ports";

export type DiskSnapshot = {
  raw: string;
  text: string;
};

type TextReader = Pick<FileSystemPort, "readText">;

/**
 * Reads a file and its LF-normalised text for comparisons with the editor.
 * Anything but a file that is certainly missing counts as unreadable.
 */
export async function readDisk(
  fs: TextReader,
  path: string,
): Promise<DiskSnapshot | "missing" | "unreadable"> {
  try {
    const raw = await fs.readText(path);
    return { raw, text: toLf(raw) };
  } catch (error) {
    return error instanceof DocumentMissingError ? "missing" : "unreadable";
  }
}

/**
 * Reads a file like `readDisk`, for callers that only care about its text;
 * undefined when it is missing, unreadable, or too large.
 */
export async function readDiskSnapshot(
  fs: TextReader,
  path: string,
): Promise<DiskSnapshot | undefined> {
  const disk = await readDisk(fs, path);
  return typeof disk === "string" ? undefined : disk;
}
