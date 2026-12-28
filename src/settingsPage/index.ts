import { getVersion } from "@tauri-apps/api/app";
import type { AssistantAccount } from "../assistant/account";
import { isTauriRuntime } from "../runtime";
import type { SettingsBinding } from "../settings";
import type { UpdateController } from "../updates/updateController";
import { ASSISTANT_SECTION, assistantSection } from "./assistantSection";
import { bindSettingsPage, type SettingsPage } from "./bindSettingsPage";
import { appearanceSection, writingSection } from "./sections";
import { UPDATES_SECTION, updatesSection } from "./updatesSection";

type SettingsPageDeps = {
  root: HTMLElement;
  background: readonly HTMLElement[];
  settings: SettingsBinding;
  updates: UpdateController;
  account: AssistantAccount;
  openStyle: () => void;
  onClose: () => void;
};

/**
 * Builds the settings page and redraws it whenever settings change. The updater
 * and the AI sign-in redraw only their own section, because a redraw empties a
 * half-typed API key.
 */
export function installSettingsPage(deps: SettingsPageDeps): SettingsPage {
  const { settings, updates, account } = deps;
  let version = "…";
  const page = bindSettingsPage(deps.root, {
    sections: () => [
      writingSection(settings),
      assistantSection({ settings, account, openStyle: deps.openStyle }),
      appearanceSection(settings),
      updatesSection({ settings, updates, version }),
    ],
    background: deps.background,
    onClose: deps.onClose,
  });
  settings.onChange(() => page.refresh());
  updates.onStatusChange(() => page.refresh(UPDATES_SECTION));
  account.onChange(() => page.refresh(ASSISTANT_SECTION));
  void readAppVersion().then((installed) => {
    version = installed;
    page.refresh(UPDATES_SECTION);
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
