import type { DownloadEvent } from "@tauri-apps/plugin-updater";
import type { DownloadProgress } from "./updateController";

/**
 * Turns the updater's started/progress/finished events into a running
 * fraction. Reports null until the server announced a content length, and
 * otherwise only whole-percent steps, so per-chunk events stay cheap.
 */
export function trackDownload(onProgress: DownloadProgress): (event: DownloadEvent) => void {
  let total: number | null = null;
  let received = 0;
  let reported: number | null | undefined;
  const report = (fraction: number | null): void => {
    const step = fraction === null ? null : Math.floor(fraction * 100) / 100;
    if (step !== reported) {
      reported = step;
      onProgress(step);
    }
  };
  return (event) => {
    switch (event.event) {
      case "Started":
        total = event.data.contentLength ?? null;
        report(total === null ? null : 0);
        return;
      case "Progress":
        received += event.data.chunkLength;
        report(total === null ? null : Math.min(1, received / total));
        return;
      case "Finished":
        report(1);
    }
  };
}
