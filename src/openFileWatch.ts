import type { WatchEventKind } from "./document/ports";

type StartWatch = (
  path: string,
  onEvent: (eventPaths: string[], kind: WatchEventKind) => void,
) => Promise<() => void>;

type OpenFileWatch = {
  follow: (path: string | null) => void;
  disconnect: () => void;
};

export const OPEN_FILE_WATCH_DELAY_MS = 200;

/**
 * Follows one open file and passes on what is reported while it is the open one.
 */
export function bindOpenFileWatch(
  startWatch: StartWatch,
  onEvent: (path: string, eventPaths: string[], kind: WatchEventKind) => void,
): OpenFileWatch {
  let current: string | null = null;
  let stop: (() => void) | undefined;
  let generation = 0;

  const follow = (path: string | null): void => {
    if (path === current) {
      return;
    }
    stop?.();
    stop = undefined;
    current = path;
    const my = ++generation;
    if (path === null) {
      return;
    }
    void startWatch(path, (eventPaths, kind) => {
      if (my === generation) {
        onEvent(path, eventPaths, kind);
      }
    }).then((unwatch) => {
      if (my !== generation) {
        unwatch();
        return;
      }
      stop = unwatch;
    }).catch(() => undefined);
  };

  return {
    follow,
    disconnect: (): void => {
      follow(null);
    },
  };
}
