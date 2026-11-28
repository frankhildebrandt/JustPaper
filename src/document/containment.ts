import {
  isSafeProjectRelative,
  normalizeFsPath,
  relativeFromRoot,
} from "../projectPath";
import type { FileSystemPort } from "./ports";

type ContainmentFs = Pick<FileSystemPort, "exists" | "lstat">;

/**
 * Lists `root` followed by each existing-or-not ancestor of `relative` below it.
 */
function descendingPaths(root: string, relative: string): string[] {
  let current = normalizeFsPath(root).replace(/\/+$/, "");
  const paths: string[] = [];
  for (const part of normalizeFsPath(relative).split("/")) {
    if (part === "" || part === ".") {
      continue;
    }
    current = `${current}/${part}`;
    paths.push(current);
  }
  return paths;
}

/**
 * Returns whether `destination` stays inside `root`: no `..` escape and no
 * symlink on the existing part of the way down. Missing tails are allowed so
 * new files can be created.
 */
export async function isContainedDestination(
  fs: ContainmentFs,
  root: string,
  destination: string,
): Promise<boolean> {
  const relative = relativeFromRoot(root, destination);
  if (relative === undefined || !isSafeProjectRelative(relative)) {
    return false;
  }
  try {
    for (const path of descendingPaths(root, relative)) {
      if (!(await fs.exists(path))) {
        return true;
      }
      if ((await fs.lstat(path)).isSymlink) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}
