import {
  createFileHistory,
  goBack,
  goForward,
  recordVisit,
  renameInHistory,
} from "../fileHistory";

export type HopDirection = "back" | "forward";

export type NavigationHistory = {
  remember: (from: string | null, to: string | null) => void;
  hop: (
    direction: HopDirection,
    current: string | null,
    switchTo: (path: string) => Promise<boolean>,
  ) => Promise<void>;
  rename: (from: string, to: string) => void;
};

/**
 * Tracks back/forward file visits; visits caused by a hop are not re-recorded.
 */
export function bindNavigationHistory(): NavigationHistory {
  let history = createFileHistory();
  let hopping = false;
  return {
    remember: (from, to) => {
      if (hopping || from === to) {
        return;
      }
      history = recordVisit(history, from);
    },
    hop: async (direction, current, switchTo) => {
      const next = direction === "back" ? goBack(history, current) : goForward(history, current);
      if (next === undefined) {
        return;
      }
      hopping = true;
      try {
        if (await switchTo(next.path)) {
          history = next.history;
        }
      } finally {
        hopping = false;
      }
    },
    rename: (from, to) => {
      history = renameInHistory(history, from, to);
    },
  };
}
