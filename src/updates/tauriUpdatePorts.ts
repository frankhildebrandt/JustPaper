import { invoke } from "@tauri-apps/api/core";
import { ask, message } from "@tauri-apps/plugin-dialog";
import { relaunch } from "@tauri-apps/plugin-process";
import { check } from "@tauri-apps/plugin-updater";
import { trackDownload } from "./downloadProgress";
import type { UpdatePorts } from "./updateController";

/**
 * Wires the update controller to the Tauri updater, dialog, and process plugins.
 */
export function createTauriUpdatePorts(
  prepareToQuit: () => Promise<boolean>,
  isOnlyWindow: () => Promise<boolean>,
): UpdatePorts {
  return {
    canSelfUpdate: () => invoke<boolean>("can_self_update"),
    check: async () => {
      const update = await check();
      return update === null
        ? null
        : {
            version: update.version,
            download: (onProgress) => update.download(trackDownload(onProgress)),
            install: ({ relaunch: restartAfterInstall }) => update.install({ restartAfterInstall }),
          };
    },
    askToInstall: (version) =>
      ask(`JustPaper ${version} ist verfügbar. Jetzt aktualisieren und neu starten?`, {
        title: "JustPaper",
        kind: "info",
        okLabel: "Aktualisieren",
        cancelLabel: "Später",
      }),
    prepareToQuit: async () => {
      if (await isOnlyWindow()) {
        return prepareToQuit();
      }
      await message("Bitte zuerst die anderen JustPaper-Fenster schließen.", {
        title: "JustPaper",
        kind: "info",
      });
      return false;
    },
    relaunch,
    now: () => new Date(),
  };
}
