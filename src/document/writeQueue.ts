import type { FileLockPort } from "./ports";

export type WriteQueue = {
  run: <T>(task: () => Promise<T>) => Promise<T>;
  idle: () => Promise<void>;
};

/**
 * Serialises disk writes so they land in submission order; `idle` waits for
 * every task queued so far, whether it succeeded or failed.
 */
export function createWriteQueue(): WriteQueue {
  let tail: Promise<void> = Promise.resolve();
  return {
    run: <T>(task: () => Promise<T>): Promise<T> => {
      const result = tail.then(task);
      tail = result.then(
        () => undefined,
        () => undefined,
      );
      return result;
    },
    idle: () => tail,
  };
}

/**
 * What is left to do once a step is done, such as waiting for an answer. It
 * runs outside the queue, which must never wait for the user.
 */
export type FollowUp = () => boolean | Promise<boolean>;

export type StepOrder = { queue: WriteQueue; fileLock: FileLockPort };

/**
 * Runs `step` in the queue and its follow-up afterwards, for steps that read or
 * write the file at `pathOf()` and must not be overtaken halfway, neither by
 * this window nor by another one. The path is looked up once it is the step's
 * turn, as the open file may be renamed until then.
 */
export async function runStep(
  { queue, fileLock }: StepOrder,
  pathOf: () => string | null,
  step: () => Promise<FollowUp>,
): Promise<boolean> {
  const followUp = await queue.run(() => {
    const path = pathOf();
    return path === null ? step() : fileLock.run(path, step);
  });
  return followUp();
}
