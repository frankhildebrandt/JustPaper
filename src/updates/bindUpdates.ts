import type { DocumentBinding } from "../document";
import { isTauriRuntime } from "../runtime";
import type { AppWindows } from "../windows/appWindows";
import type { AppSettings, SettingsBinding } from "../settings";
import { createTauriUpdatePorts } from "./tauriUpdatePorts";
import { createUpdateController, type UpdateController } from "./updateController";
import { bindUpdateSchedule } from "./updateSchedule";

/**
 * Starts the updater: the main window checks after launch and periodically
 * while automatic checks are on. An update replaces the whole app, so it only
 * installs from the last open window, on request or when the user quits.
 */
export function bindUpdates(
  settings: SettingsBinding,
  paperDoc: Pick<DocumentBinding, "prepareToQuit" | "addQuitTask">,
  appWindows: Pick<AppWindows, "isMain" | "isOnlyWindow">,
): UpdateController {
  const updates = createUpdateController(createTauriUpdatePorts(paperDoc.prepareToQuit, appWindows.isOnlyWindow), {
    autoInstall: () => settings.get().autoInstallUpdates,
  });
  const schedule = bindUpdateSchedule(() => void updates.check("automatic"));
  const follow = (current: AppSettings): void => {
    schedule.setEnabled(isTauriRuntime() && appWindows.isMain && current.autoCheckUpdates);
  };
  follow(settings.get());
  settings.onChange(follow);
  paperDoc.addQuitTask(async () => {
    if (await appWindows.isOnlyWindow()) {
      await updates.installOnQuit();
    }
  });
  return updates;
}
