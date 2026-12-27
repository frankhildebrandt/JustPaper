import type { SettingsBinding } from "../settings";
import { setSwitch, type SettingSwitch } from "../settingsChoices";
import type { MenuEntry } from "./spec";

/** Builds one check entry per on/off setting. */
export function switchEntries(settings: SettingsBinding, switches: readonly SettingSwitch[]): MenuEntry[] {
  return switches.map(({ key, text, accelerator }) => ({
    kind: "check",
    id: `switch-${key}`,
    text,
    accelerator,
    checked: settings.get()[key],
    run: () => setSwitch(settings, key, !settings.get()[key]),
  }));
}
