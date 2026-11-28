import { describe, expect, it } from "vitest";
import { describeUpdateStatus, isBusy } from "./updateStatus";

const AT = new Date(2026, 10, 28, 9, 5);

describe("describeUpdateStatus", () => {
  it("names the time of the last successful check", () => {
    expect(describeUpdateStatus({ kind: "upToDate", checkedAt: AT })).toBe(
      "JustPaper ist aktuell. Zuletzt geprüft um 09:05 Uhr.",
    );
  });

  it("shows download progress as a whole percentage", () => {
    expect(describeUpdateStatus({ kind: "downloading", version: "0.4.0", progress: 0.426 })).toBe(
      "Lade Version 0.4.0 … 43 %",
    );
  });

  it("omits the percentage while the size is unknown", () => {
    expect(describeUpdateStatus({ kind: "downloading", version: "0.4.0", progress: null })).toBe(
      "Lade Version 0.4.0 …",
    );
  });

  it("explains failures with their message", () => {
    expect(describeUpdateStatus({ kind: "failed", message: "offline", checkedAt: AT })).toBe(
      "Suche um 09:05 Uhr fehlgeschlagen: offline",
    );
  });

  it("says when an update installs on quit", () => {
    expect(describeUpdateStatus({ kind: "ready", version: "0.4.0" })).toBe(
      "Version 0.4.0 ist bereit und wird beim Beenden installiert.",
    );
  });
});

describe("isBusy", () => {
  it("is true only while checking or downloading", () => {
    expect(isBusy({ kind: "checking" })).toBe(true);
    expect(isBusy({ kind: "downloading", version: "1", progress: null })).toBe(true);
    expect(isBusy({ kind: "available", version: "1" })).toBe(false);
    expect(isBusy({ kind: "idle" })).toBe(false);
  });
});
