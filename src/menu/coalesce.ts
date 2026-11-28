/**
 * Wraps `task` so overlapping calls never run concurrently: a call made while
 * a run is in flight schedules exactly one more run afterwards, and every
 * caller's promise settles when the work it asked for is done.
 */
export function coalesce(task: () => Promise<void>): () => Promise<void> {
  let running: Promise<void> | null = null;
  let again = false;

  const loop = async (): Promise<void> => {
    try {
      do {
        again = false;
        await task().catch(() => undefined);
      } while (again);
    } finally {
      running = null;
    }
  };

  return () => {
    if (running !== null) {
      again = true;
      return running;
    }
    running = loop();
    return running;
  };
}
