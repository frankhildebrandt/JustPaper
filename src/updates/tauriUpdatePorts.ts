import { invoke } from "@tauri-apps/api/core";
import { ask } from "@tauri-apps/plugin-dialog";
import { relaunch } from "@tauri-apps/plugin-process";
import { check } from "@tauri-apps/plugin-updater";
import type { UpdatePorts } from "./offerUpdate";

/**
 * Wires update offers to the Tauri updater, dialog, and process plugins.
 */
export function createTauriUpdatePorts(prepareToQuit: () => Promise<boolean>): UpdatePorts {
  return {
    canSelfUpdate: () => invoke<boolean>("can_self_update"),
    check: async () => {
      const update = await check();
      return update === null
        ? null
        : { version: update.version, install: () => update.downloadAndInstall() };
    },
    ask: (version) =>
      ask(`JustPaper ${version} ist verfügbar. Jetzt aktualisieren und neu starten?`, {
        title: "JustPaper",
        kind: "info",
        okLabel: "Aktualisieren",
        cancelLabel: "Später",
      }),
    prepareToQuit,
    relaunch,
  };
}
