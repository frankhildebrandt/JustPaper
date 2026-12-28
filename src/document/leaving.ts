import { applyFileGone, isDirty } from "../documentSession";
import { baseName } from "../projectPath";
import type { EditorBuffer } from "./editorBuffer";
import type { DialogPort, FileSystemPort } from "./ports";
import type { Saving } from "./saving";
import type { SessionStore } from "./sessionStore";
import type { WriteQueue } from "./writeQueue";

const LOOK_FOR_MS = 1000;
const LOOK_AGAIN_MS = 100;

export type LeaveRequest = {
  /** Whether no later request has taken the place of this one. */
  isLatest: () => boolean;
  /** The revision of the text that the user gave up or saved for this request. */
  decided?: number;
};

/** Gets ready to replace the text; undefined when that is not possible. */
type Prepare = () => Promise<(() => void) | undefined>;

export type Leaving = {
  /** Starts a request to replace or close the open document. */
  startRequest: () => LeaveRequest;
  /**
   * Leaves the open text once nothing is lost by that; true when it is done.
   * `isReplaced` tells whether the exchange takes the text out of the editor.
   */
  leave: (request: LeaveRequest, prepare: Prepare, isReplaced?: () => boolean) => Promise<boolean>;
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
 * Guards the open text when it is replaced: unsaved changes are asked about,
 * and so is a file deleted outside the app, which leaves the only copy in the
 * editor.
 */
export function bindLeaving({ store, fs, dialogs, buffer, queue, saving }: LeavingDeps): Leaving {
  let latestRequest: LeaveRequest | undefined;

  const startRequest = (): LeaveRequest => {
    const request: LeaveRequest = { isLatest: () => request === latestRequest };
    latestRequest = request;
    return request;
  };

  /**
   * Looks for the open file for a second at most, as some programs delete it to
   * save it anew. No answer counts as not seen.
   */
  const isFileSeen = async (): Promise<boolean> => {
    const { path } = store.get();
    let isOver = false;
    const look = async (): Promise<boolean> => {
      while (!isOver) {
        if (path === null || (await fs.isThere(path).catch(() => false))) {
          return true;
        }
        await pause(LOOK_AGAIN_MS);
      }
      return false;
    };
    const isSeen = await Promise.race([look(), pause(LOOK_FOR_MS)]);
    isOver = true;
    return isSeen === true;
  };

  const isDecided = (request: LeaveRequest): boolean => request.decided === buffer.revision();

  /**
   * Lands pending writes, then asks about unsaved changes unless the text stays
   * in the editor; true means go ahead.
   * Text given up or saved to another place by that is decided about; text
   * saved to its own file is still looked for.
   */
  const settle = async (request: LeaveRequest, isReplaced: () => boolean): Promise<boolean> => {
    await saving.flushPending();
    if (!request.isLatest()) {
      return false;
    }
    if (!isReplaced() || isDecided(request) || !isDirty(store.get(), buffer.text())) {
      return true;
    }
    const { path } = store.get();
    const mayGo = await saving.confirmProceed();
    const isGivenUp = isDirty(store.get(), buffer.text());
    if (isGivenUp || store.get().path !== path) {
      request.decided = buffer.revision();
    }
    return mayGo;
  };

  /**
   * Asks about text whose file is gone; true means go ahead. The text counts as
   * unsaved from then on, so no other file at its place replaces it unasked. The
   * answer is about the text as it was when the question came up, and means
   * nothing once a later request has come.
   */
  const rescue = async (request: LeaveRequest): Promise<boolean> => {
    const revision = buffer.revision();
    const draft = saving.takeDraft();
    store.set(applyFileGone(store.get()));
    const choice = await dialogs.askSaveMissing(baseName(store.get().path ?? ""));
    if (!request.isLatest() || choice === "cancel") {
      return false;
    }
    if (choice === "save" && !(await saving.saveAs(undefined, draft))) {
      return false;
    }
    request.decided = revision;
    return true;
  };

  /**
   * Takes note of the open document; the returned check says whether it was
   * neither edited, saved nor replaced since.
   */
  const watchForChanges = (): (() => boolean) => {
    const revision = buffer.revision();
    const { path, lastSaved } = store.get();
    return () => {
      const session = store.get();
      return (
        buffer.revision() === revision && session.path === path && session.lastSaved === lastSaved
      );
    };
  };

  /**
   * Looking for the file and the exchange are one queue step, so that nothing
   * comes in between. Every question stays outside, and the round starts anew
   * after it, as after a change of the open document.
   */
  const leave = async (
    request: LeaveRequest,
    prepare: Prepare,
    isReplaced = () => true,
  ): Promise<boolean> => {
    while (await settle(request, isReplaced)) {
      const isUnchanged = watchForChanges();
      const isCurrent = (): boolean => request.isLatest() && isUnchanged();
      const exchange = await prepare();
      if (exchange === undefined) {
        return false;
      }
      const outcome = await queue.run(async () => {
        const needsFile = isCurrent() && isReplaced() && !isDecided(request);
        const isMissing = needsFile && !(await isFileSeen());
        if (!isCurrent()) {
          return "changed";
        }
        if (isMissing) {
          return "missing";
        }
        exchange();
        return "left";
      });
      if (outcome === "left") {
        return true;
      }
      if (outcome === "missing" && !(await rescue(request))) {
        return false;
      }
    }
    return false;
  };

  return { startRequest, leave };
}
