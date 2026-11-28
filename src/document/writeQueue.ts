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
