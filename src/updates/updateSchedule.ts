export const STARTUP_DELAY_MS = 5_000;
export const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
export const TICK_MS = 15 * 60 * 1000;

export type UpdateSchedule = {
  setEnabled: (enabled: boolean) => void;
};

/**
 * Runs `runCheck` shortly after it is enabled (so launching stays instant)
 * and then whenever `CHECK_INTERVAL_MS` has passed. It polls on a short tick
 * against the wall clock, because webview timers pause while the computer
 * sleeps and a plain long interval would drift by days.
 */
export function bindUpdateSchedule(runCheck: () => void): UpdateSchedule {
  let lastRun: number | null = null;
  let startup: ReturnType<typeof setTimeout> | undefined;
  let ticker: ReturnType<typeof setInterval> | undefined;

  const runIfDue = (): void => {
    if (lastRun !== null && Date.now() - lastRun < CHECK_INTERVAL_MS) {
      return;
    }
    lastRun = Date.now();
    runCheck();
  };

  const stop = (): void => {
    clearTimeout(startup);
    clearInterval(ticker);
    startup = undefined;
    ticker = undefined;
  };

  return {
    setEnabled: (enabled) => {
      if (!enabled) {
        stop();
        return;
      }
      if (ticker !== undefined) {
        return;
      }
      startup = setTimeout(runIfDue, STARTUP_DELAY_MS);
      ticker = setInterval(runIfDue, TICK_MS);
    },
  };
}
