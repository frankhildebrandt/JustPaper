import type { FileInfo, FileSystemPort } from "./ports";

export const ATOMIC_TEMP_SUFFIX = ".justpaper-save";

const PERMISSION_BITS = 0o7777;

type AtomicFs = Pick<FileSystemPort, "exists" | "lstat" | "writeText" | "rename">;

async function lstatIfExists(fs: AtomicFs, path: string): Promise<FileInfo | undefined> {
  return (await fs.exists(path)) ? fs.lstat(path) : undefined;
}

function permissionsOf(info: FileInfo | undefined): number | undefined {
  return info?.mode == null ? undefined : info.mode & PERMISSION_BITS;
}

/**
 * Writes `text` to `path` through a sibling temp file and a rename, so a crash
 * mid-write never leaves a truncated document. Symlinks are written in place to
 * keep the link, existing permission bits carry over, and a refused rename
 * (e.g. a locked target on Windows) falls back to an in-place write.
 * Without `mayCreate` it returns false when no file is at `path` anymore, and
 * leaves the temp file for the next write.
 */
export async function writeTextAtomically(
  fs: AtomicFs,
  path: string,
  text: string,
  mayCreate = true,
): Promise<boolean> {
  const info = await lstatIfExists(fs, path);
  if (info?.isSymlink) {
    await fs.writeText(path, text);
    return true;
  }
  const temp = `${path}${ATOMIC_TEMP_SUFFIX}`;
  await fs.writeText(temp, text, permissionsOf(info));
  if (!mayCreate && !(await fs.exists(path))) {
    return false;
  }
  try {
    await fs.rename(temp, path);
  } catch {
    await fs.writeText(path, text);
  }
  return true;
}
