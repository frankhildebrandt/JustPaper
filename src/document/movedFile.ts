import { isCaseOnlyRename } from "../caseRename";
import { baseName, dirName, isSamePath } from "../projectPath";
import type { FileInfo, FileSystemPort, WatchEventKind } from "./ports";

export type MovedFile = {
  /** Remembers which file is at `path`, so that it is known again under another name. */
  note: (path: string) => Promise<void>;
  /**
   * Looks through the paths of a watch event for the file noted at `path`; true
   * when it has another name there. A file that was deleted is forgotten, as the
   * system may give its inode to a new one.
   */
  recognise: (path: string, eventPaths: string[], kind: WatchEventKind) => Promise<boolean>;
  /** Whether the file noted at `path` was recognised under another name. */
  isRecognised: () => boolean;
  /**
   * The path the file from `path` has now; undefined when that is not certain.
   * While a file is still at `path`, only another spelling of its name counts.
   */
  newPath: (path: string, isGone: boolean) => Promise<string | undefined>;
};

/** Whether both are the same file, as far as inode numbers tell. */
export function hasSameInode(a: FileInfo, b: FileInfo): boolean {
  return a.ino === b.ino && a.dev === b.dev;
}

/**
 * Knows the open file again after a rename within its folder: by its inode, or
 * without inode numbers (Windows) by the system's own report of the rename.
 */
export function bindMovedFile(fs: Pick<FileSystemPort, "lstat">): MovedFile {
  let noted: { path: string; info: FileInfo } | null = null;
  let recognised: string | null = null;

  const lookAt = (path: string): Promise<FileInfo | null> => fs.lstat(path).catch(() => null);

  const isNoted = async (path: string, name: string, isReported: boolean): Promise<boolean> => {
    const info = await lookAt(name);
    if (info === null || noted?.path !== path) {
      return false;
    }
    return info.ino === null ? isReported : hasSameInode(info, noted.info);
  };

  const note = async (path: string): Promise<void> => {
    const info = await lookAt(path);
    if (info !== null) {
      noted = { path, info };
      recognised = null;
    }
  };

  const recognise = async (
    path: string,
    eventPaths: string[],
    kind: WatchEventKind,
  ): Promise<boolean> => {
    const isFromPath = isSamePath(eventPaths[0] ?? "", path);
    if (kind === "removed" && isFromPath) {
      noted = null;
      recognised = null;
    }
    const folder = path.slice(0, path.length - baseName(path).length);
    const siblings = eventPaths
      .filter((eventPath) => isSamePath(dirName(eventPath), dirName(path)))
      .map((eventPath) => folder + baseName(eventPath))
      .filter((sibling) => sibling !== path);
    let isFound = false;
    for (const sibling of siblings) {
      if (await isNoted(path, sibling, kind === "renamed" && isFromPath)) {
        recognised = sibling;
        isFound = true;
      }
    }
    return isFound;
  };

  const newPath = async (path: string, isGone: boolean): Promise<string | undefined> => {
    const name = recognised;
    if (name === null || !(isGone || isCaseOnlyRename(path, name))) {
      return undefined;
    }
    return (await isNoted(path, name, true)) ? name : undefined;
  };

  return { note, recognise, isRecognised: () => recognised !== null, newPath };
}
