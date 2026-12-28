import { isDirty } from "../documentSession";
import { baseName } from "../projectPath";
import type { EditorBuffer } from "./editorBuffer";
import type { DialogPort, FileSystemPort } from "./ports";
import type { Saving } from "./saving";
import type { SessionStore } from "./sessionStore";
import type { WriteQueue } from "./writeQueue";

const LOOK_FOR_MS = 1000;
const LOOK_AGAIN_MS = 100;

/** Whether no later request has taken the place of this one. */
type IsLatest = () => boolean;

export type Leaving = {
  /** Starts a request to replace or close the open document. */
  startRequest: () => IsLatest;
  /** Lands pending writes, then asks about unsaved changes; true means go ahead. */
  settle: (isLatest: IsLatest) => Promise<boolean>;
  /**
   * Whether the settled text may be left. Text typed meanwhile, or a later
   * request, needs no question here, so the caller has to check for both.
   */
  mayLeave: (isLatest: IsLatest) => Promise<boolean>;
  /** Settles the text and leaves it, unless `isReplaced` says that it stays open. */
  release: (isLatest: IsLatest, isReplaced?: () => boolean) => Promise<boolean>;
};

type LeavingDeps = {
  store: SessionStore;
  fs: Pick<FileSystemPort, "isThere">;
  dialogs: DialogPort;
  buffer: EditorBuffer;
  queue: WriteQueue;
  saving: Saving;
};

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Guards the open text right before it is replaced: a file deleted outside the
 * app leaves its only copy in the editor. Looking for it is no queue step, so a
 * silent drive never holds up saving the text elsewhere.
 */
export function bindLeaving({ store, fs, dialogs, buffer, queue, saving }: LeavingDeps): Leaving {
  let latestRequest = 0;

  const startRequest = (): IsLatest => {
    latestRequest += 1;
    const request = latestRequest;
    return () => request === latestRequest;
  };

  /**
   * Looks for the open file for about a second, as some programs delete it to
   * save it anew. A file renamed or saved elsewhere meanwhile is looked for
   * there. No answer counts as not seen.
   */
  const isFileSeen = async (): Promise<boolean> => {
    const { path: firstPath } = store.get();
    let isOver = false;
    const look = async (): Promise<boolean> => {
      while (!isOver) {
        const { path } = store.get();
        if (path === null || (await fs.isThere(path).catch(() => false))) {
          return true;
        }
        await pause(LOOK_AGAIN_MS);
      }
      return false;
    };
    const isSeen = await Promise.race([look(), pause(LOOK_FOR_MS)]);
    isOver = true;
    return isSeen === true || (store.get().path !== firstPath && isFileSeen());
  };

  /**
   * Looks for the open file while the queue is idle, and again when a step came
   * in between, as the text is replaced only after that one.
   */
  const isFileSeenLast = async (): Promise<boolean> => {
    let steps: Promise<void>;
    do {
      steps = queue.idle();
      await steps;
      if (!(await isFileSeen())) {
        return false;
      }
    } while (queue.idle() !== steps);
    return true;
  };

  const settle = async (isLatest: IsLatest): Promise<boolean> => {
    await saving.flushPending();
    return isLatest() && saving.confirmProceed();
  };

  /**
   * Settled text that is still unsaved was given up by the user already. An
   * answer that comes when another text is open never saves that one.
   */
  const mayLeave = async (isLatest: IsLatest): Promise<boolean> => {
    const revision = buffer.revision();
    const isGivenUp = isDirty(store.get(), buffer.text());
    if (isGivenUp || (await isFileSeenLast()) || !isLatest() || buffer.revision() !== revision) {
      return true;
    }
    const generation = buffer.generation();
    const choice = await dialogs.askSaveMissing(baseName(store.get().path ?? ""));
    if (choice === "save") {
      return buffer.generation() === generation && saving.saveAs();
    }
    return choice === "discard";
  };

  const release = async (isLatest: IsLatest, isReplaced = () => true): Promise<boolean> => {
    while (await settle(isLatest)) {
      const revision = buffer.revision();
      if (isReplaced() && !(await mayLeave(isLatest))) {
        return false;
      }
      if (isLatest() && buffer.revision() === revision) {
        return true;
      }
    }
    return false;
  };

  return { startRequest, settle, mayLeave, release };
}
