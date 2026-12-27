import { isDirty } from "../documentSession";
import type { EditorBuffer } from "./editorBuffer";
import type { FileSystemPort } from "./ports";
import type { SessionStore } from "./sessionStore";
import type { WriteQueue } from "./writeQueue";

/** Some programs delete a file and put the new one in its place when they save. */
const REPLACING_MS = 1000;

/** A drive that is gone may leave us without an answer for minutes. */
const ANSWER_MS = 1000;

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
  /** Counts the text of the open file as unsaved, without another look. */
  giveUp: () => void;
  /**
   * Looks once and gives up at once on a file that is not seen. Only for use
   * within a queue step, as a rename moves the file before its path changes.
   */
  giveUpUnlessSeen: () => Promise<void>;
  /**
   * Waits until the file is seen or its text counts as unsaved. A file that is
   * gone again right away gets no second chance.
   */
  notice: () => Promise<void>;
};

type MissingFileDeps = {
  store: SessionStore;
  fs: FileSystemPort;
  buffer: EditorBuffer;
  queue: WriteQueue;
  /** Compares the text with the file, which may have it after all. */
  refresh: () => void;
};

/**
 * Finds out whether the open file is still there. Only the sight of it counts:
 * a drive that gives no answer in time may have lost the file as well. At most
 * one check runs, and it is about one absence of one file.
 */
export function bindMissingFile(deps: MissingFileDeps): MissingFile {
  const { store, fs, buffer, queue, refresh } = deps;
  let check: Check | null = null;

  const dismiss = (isBack: boolean): void => {
    check?.end(isBack);
    check = null;
  };

  const giveUp = (): void => {
    store.set({ ...store.get(), isMissing: true });
    dismiss(false);
  };

  /** Whether the file is seen in time, which ends the check. A late sight still clears the text. */
  const isSeen = async (path: string): Promise<boolean> => {
    const isOpen = (): boolean => store.get().path === path;
    const answer = fs.isThere(path).catch(() => false);
    void answer.then((isThere) => {
      if (isThere && isOpen() && store.get().isMissing) {
        refresh();
      }
    });
    const isThere = await inTime(answer);
    if (isThere && isOpen()) {
      dismiss(true);
    }
    return isThere || !isOpen();
  };

  /** Whether the open text, as far as it counts as saved, is seen to have its file. */
  const isSafe = async (): Promise<boolean> => {
    const session = store.get();
    return session.path === null || isDirty(session, buffer.text()) || isSeen(session.path);
  };

  /** Looks once more, unless the check has ended meanwhile. */
  const conclude = async (path: string, concluded: Check): Promise<void> => {
    if (check === concluded && !(await isSeen(path)) && check === concluded) {
      giveUp();
    }
  };

  const startCheck = (path: string): Check => {
    let resolve!: (isBack: boolean) => void;
    const isBack = new Promise<boolean>((settle) => {
      resolve = settle;
    });
    const timer = setTimeout(() => void queue.run(() => conclude(path, started)), REPLACING_MS);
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
    check ??= startCheck(path);
    return check.isBack;
  };

  const giveUpUnlessSeen = async (): Promise<void> => {
    if (!(await isSafe())) {
      giveUp();
    }
  };

  const notice = async (): Promise<void> => {
    if (!(await queue.run(isSafe)) && (await suspect())) {
      await queue.run(giveUpUnlessSeen);
    }
  };

  return { suspect, dismiss, giveUp, giveUpUnlessSeen, notice };
}

/** The answer, or false when it takes too long. */
function inTime(answer: Promise<boolean>): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), ANSWER_MS);
    void answer.then((result) => {
      clearTimeout(timer);
      resolve(result);
    });
  });
}
