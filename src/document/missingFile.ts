import { isDirty } from "../documentSession";
import { readDisk } from "./diskText";
import type { EditorBuffer } from "./editorBuffer";
import type { FileSystemPort } from "./ports";
import type { SessionStore } from "./sessionStore";
import type { WriteQueue } from "./writeQueue";

/** Some programs delete a file and put the new one in its place when they save. */
const REPLACING_MS = 1000;

type Check = { isBack: Promise<boolean>; end: (isBack: boolean) => void };

export type MissingFile = {
  /**
   * Follows up on an open file that was not found: unless it is soon back, its
   * text counts as unsaved. Resolves to whether it is back; a check that is
   * under way is joined.
   */
  suspect: () => Promise<boolean>;
  /** Ends the check, as the file is back or, with false, no longer open. */
  dismiss: (isBack: boolean) => void;
  /**
   * Whether the text counts as saved although its file is gone. Only for use
   * within a queue step, as a rename moves the file before its path changes.
   */
  isOverlooked: () => Promise<boolean>;
  /** Waits until the text of a file that is gone counts as unsaved, or the file is back. */
  notice: () => Promise<void>;
};

type MissingFileDeps = {
  store: SessionStore;
  fs: FileSystemPort;
  buffer: EditorBuffer;
  queue: WriteQueue;
};

/**
 * Finds out whether the open file is gone for good. At most one check runs, and
 * it is about one absence of one file.
 */
export function bindMissingFile({ store, fs, buffer, queue }: MissingFileDeps): MissingFile {
  let check: Check | null = null;

  /**
   * Whether there is certainly no open file. `exists` also says no when a
   * folder is closed to us; trying to read a missing file costs next to nothing.
   */
  const isGone = async (): Promise<boolean> => {
    const { path } = store.get();
    if (path === null || (await fs.exists(path).catch(() => true))) {
      return false;
    }
    return (await readDisk(fs, path)) === "missing" && store.get().path === path;
  };

  const dismiss = (isBack: boolean): void => {
    check?.end(isBack);
    check = null;
  };

  /** Looks once more, unless the check has ended meanwhile. */
  const conclude = async (concluded: Check): Promise<void> => {
    const isBack = !(await isGone());
    if (check !== concluded) {
      return;
    }
    if (!isBack) {
      store.set({ ...store.get(), isMissing: true });
    }
    dismiss(isBack);
  };

  const startCheck = (): Check => {
    let resolve!: (isBack: boolean) => void;
    const isBack = new Promise<boolean>((settle) => {
      resolve = settle;
    });
    const timer = setTimeout(() => void queue.run(() => conclude(started)), REPLACING_MS);
    const started: Check = {
      isBack,
      end: (result) => {
        clearTimeout(timer);
        resolve(result);
      },
    };
    return started;
  };

  const suspect = (): Promise<boolean> => {
    const { path, isMissing } = store.get();
    if (path === null || isMissing) {
      return Promise.resolve(false);
    }
    check ??= startCheck();
    return check.isBack;
  };

  const isOverlooked = async (): Promise<boolean> =>
    !isDirty(store.get(), buffer.text()) && (await isGone());

  const notice = async (): Promise<void> => {
    if ((await queue.run(isOverlooked)) && (await suspect())) {
      await notice();
    }
  };

  return { suspect, dismiss, isOverlooked, notice };
}
