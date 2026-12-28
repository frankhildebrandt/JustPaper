import { isCaseOnlyRename } from "./caseRename";
import { isSamePath } from "./projectPath";

type StartWatch = (
  path: string,
  onEvent: (eventPaths: string[]) => void,
) => Promise<() => void>;

type OpenFileWatch = {
  follow: (path: string | null) => void;
  disconnect: () => void;
};

export const OPEN_FILE_WATCH_DELAY_MS = 200;

/**
 * Follows one open file and notifies when that file's path appears in a watch
 * event, in whatever case, or separately when only other paths do.
 */
export function bindOpenFileWatch(
  startWatch: StartWatch,
  onFileChanged: () => void,
  onOthersChanged: () => void = () => undefined,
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
    void startWatch(path, (eventPaths) => {
      if (my !== generation) {
        return;
      }
      const isAboutFile = eventPaths.some(
        (eventPath) => isSamePath(eventPath, path) || isCaseOnlyRename(path, eventPath),
      );
      (isAboutFile ? onFileChanged : onOthersChanged)();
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
