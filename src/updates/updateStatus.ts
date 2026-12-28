/**
 * Where the updater stands, as shown on the settings page.
 */
export type UpdateStatus =
  | { kind: "idle" }
  | { kind: "unsupported" }
  | { kind: "checking" }
  | { kind: "upToDate"; checkedAt: Date }
  | { kind: "available"; version: string }
  | { kind: "downloading"; version: string; progress: number | null }
  | { kind: "ready"; version: string }
  | { kind: "installed"; version: string }
  | { kind: "failed"; message: string; checkedAt: Date };

/**
 * Returns whether the updater is working and must not start another check.
 */
export function isBusy(status: UpdateStatus): boolean {
  return status.kind === "checking" || status.kind === "downloading";
}

/**
 * Returns a short German sentence describing `status`; `autoInstall` tells
 * whether a ready update installs itself when the app quits.
 */
export function describeUpdateStatus(status: UpdateStatus, autoInstall: boolean): string {
  switch (status.kind) {
    case "idle":
      return "Noch nicht nach Updates gesucht.";
    case "unsupported":
      return "Diese Installation wird über den Paketmanager aktualisiert.";
    case "checking":
      return "Suche nach Updates …";
    case "upToDate":
      return `JustPaper ist aktuell. Zuletzt geprüft um ${formatClock(status.checkedAt)}.`;
    case "available":
      return `Version ${status.version} ist verfügbar.`;
    case "downloading":
      return `Lade Version ${status.version} …${formatProgress(status.progress)}`;
    case "ready":
      return autoInstall
        ? `Version ${status.version} ist bereit und wird beim Beenden installiert.`
        : `Version ${status.version} ist geladen, aber noch nicht installiert.`;
    case "installed":
      return `Version ${status.version} ist installiert und läuft nach dem nächsten Start.`;
    case "failed":
      return `Suche um ${formatClock(status.checkedAt)} fehlgeschlagen: ${status.message}`;
  }
}

function formatClock(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())} Uhr`;
}

function formatProgress(progress: number | null): string {
  return progress === null ? "" : ` ${Math.round(progress * 100)} %`;
}
