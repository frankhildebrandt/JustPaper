import type { DocumentBinding } from "../document";
import { isTauriRuntime } from "../runtime";
import type { AppSettings, SettingsBinding } from "../settings";
import { createTauriUpdatePorts } from "./tauriUpdatePorts";
import { createUpdateController, type UpdateController } from "./updateController";
import { bindUpdateSchedule } from "./updateSchedule";

/**
 * Starts the updater: checks after launch and periodically while automatic
 * checks are on, follows the settings live, and installs a downloaded update
 * when the user quits.
 */
export function bindUpdates(
  settings: SettingsBinding,
  paperDoc: Pick<DocumentBinding, "prepareToQuit" | "addQuitTask">,
): UpdateController {
  const updates = createUpdateController(createTauriUpdatePorts(paperDoc.prepareToQuit), {
    autoInstall: () => settings.get().autoInstallUpdates,
  });
  const schedule = bindUpdateSchedule(() => void updates.check("automatic"));
  const follow = (current: AppSettings): void => {
    schedule.setEnabled(isTauriRuntime() && current.autoCheckUpdates);
  };
  follow(settings.get());
  settings.onChange(follow);
  paperDoc.addQuitTask(updates.installOnQuit);
  return updates;
}
