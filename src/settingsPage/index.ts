import { getVersion } from "@tauri-apps/api/app";
import type { AssistantAccount } from "../assistant/account";
import type { AssistantPort } from "../assistant/assistantPort";
import { bindInstructions } from "../assistant/instructions";
import { bindModels } from "../assistant/models";
import { openStyle } from "../assistant/styleProfile";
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
  port: AssistantPort;
  /** Runs `listener` whenever the window gets the focus. */
  onFocus: (listener: () => void) => void;
  onClose: () => void;
};

/**
 * Builds the settings page and redraws it whenever settings change. The updater
 * and the AI redraw only their own section.
 */
export function installSettingsPage(deps: SettingsPageDeps): SettingsPage {
  const { settings, updates, account, port } = deps;
  let version = "…";
  let styleProblem: string | undefined;
  const refreshAssistant = (): void => page.refresh(ASSISTANT_SECTION);
  const catalog = bindModels(port, settings, account, refreshAssistant);
  const instructions = bindInstructions(port, refreshAssistant);
  const loadInstructions = (): void => {
    if (page.shows(ASSISTANT_SECTION)) void instructions.load();
  };
  const loadModels = (): void => {
    if (page.shows(ASSISTANT_SECTION)) void catalog.load();
  };
  const showStyle = async (): Promise<void> => {
    styleProblem = await openStyle(port);
    refreshAssistant();
  };
  const page = bindSettingsPage(deps.root, {
    sections: () => [
      writingSection(settings),
      assistantSection({ settings, account, catalog, instructions, styleProblem, openStyle: () => void showStyle() }),
      appearanceSection(settings),
      updatesSection({ settings, updates, version }),
    ],
    background: deps.background,
    onShow: () => {
      loadModels();
      loadInstructions();
    },
    onClose: deps.onClose,
  });
  settings.onChange(() => page.refresh());
  deps.onFocus(loadInstructions);
  updates.onStatusChange(() => page.refresh(UPDATES_SECTION));
  account.onChange(() => {
    refreshAssistant();
    loadModels();
  });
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
