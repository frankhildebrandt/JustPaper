import { getVersion } from "@tauri-apps/api/app";
import { isTauriRuntime } from "../runtime";
import type { SettingsBinding } from "../settings";
import type { UpdateController } from "../updates/updateController";
import { bindSettingsPage, type SettingsPage } from "./bindSettingsPage";
import { appearanceSection, editorSection, markdownSection, typstSection } from "./sections";
import { updatesSection } from "./updatesSection";

export type { SettingsPage } from "./bindSettingsPage";

export type SettingsPageDeps = {
  root: HTMLElement;
  background: readonly HTMLElement[];
  settings: SettingsBinding;
  updates: UpdateController;
  onClose: () => void;
};

/**
 * Builds the settings page and redraws it whenever settings or the updater
 * change, so menu picks and update progress show up while it is open.
 */
export function installSettingsPage(deps: SettingsPageDeps): SettingsPage {
  const { settings, updates } = deps;
  let version = "…";
  const page = bindSettingsPage(deps.root, {
    sections: () => [
      appearanceSection(settings),
      editorSection(settings),
      markdownSection(settings),
      typstSection(settings),
      updatesSection({ settings, updates, version }),
    ],
    background: deps.background,
    onClose: deps.onClose,
  });
  settings.onChange(page.refresh);
  updates.onStatusChange(page.refresh);
  void readAppVersion().then((installed) => {
    version = installed;
    page.refresh();
  });
  return page;
}

/**
 * Resolves to the running app version, or "dev" outside the Tauri webview.
 */
async function readAppVersion(): Promise<string> {
  if (!isTauriRuntime()) {
    return "dev";
  }
  try {
    return await getVersion();
  } catch {
    return "unbekannt";
  }
}
