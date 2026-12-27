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

/**
 * Runs `step` in the queue and its follow-up afterwards, for steps that read or
 * write the open file and must not be overtaken halfway.
 */
export async function runStep(queue: WriteQueue, step: () => Promise<FollowUp>): Promise<boolean> {
  const followUp = await queue.run(step);
  return followUp();
}
