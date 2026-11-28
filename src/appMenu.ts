import { LogicalPosition } from "@tauri-apps/api/dpi";
import type { DocumentBinding } from "./document";
import type { HighlightModeBinding } from "./highlightMode";
import { matchesAccelerator } from "./menu/accelerator";
import { appSubmenuSpec, editMenuSpec } from "./menu/appSubmenus";
import { coalesce } from "./menu/coalesce";
import { markdownMenuSpec, typstMenuSpec } from "./menu/featureMenus";
import { fileMenuSpec } from "./menu/fileMenu";
import { renderMenu, type RenderedMenu } from "./menu/renderMenu";
import { checkStates, shortcutsOf, type MenuShortcut, type SubmenuSpec } from "./menu/spec";
import { viewMenuSpec } from "./menu/viewMenu";
import type { ParagraphNavBinding } from "./paragraphNav";
import type { ParserModeBinding } from "./parserMode";
import type { ProjectCommands } from "./projectCommands";
import { isTauriRuntime } from "./runtime";
import type { SettingsBinding } from "./settings";
import type { ViewModeBinding } from "./viewMode";
import { isWindowsChrome } from "./windowChrome";

const POPUP_OFFSET_PX = 4;

/**
 * Installs the native menu bar (macOS) or burger popup menu (Windows). The
 * menu is rebuilt when recents or the open document change; rebuilds never
 * overlap, and check marks are re-synced after every pick and every settings
 * change, wherever it came from (menu or settings page).
 */
export async function bindAppMenu(
  view: ViewModeBinding,
  parser: ParserModeBinding,
  highlight: HighlightModeBinding,
  paragraphNav: ParagraphNavBinding,
  paperDoc: DocumentBinding,
  project: ProjectCommands,
  settings: SettingsBinding,
  openSettings: () => void,
): Promise<() => void> {
  if (!isTauriRuntime()) {
    return () => undefined;
  }
  const windows = isWindowsChrome();
  const menuButton = globalThis.document.getElementById("app-menu-button");
  let rendered: RenderedMenu | null = null;
  let shortcuts: MenuShortcut[] = [];

  const refreshChecks = (): void => {
    const items = rendered?.checkItems;
    for (const [id, checked] of checkStates(specs())) {
      void items?.get(id)?.setChecked(checked);
    }
  };

  const specs = (): SubmenuSpec[] => [
    appSubmenuSpec(windows, openSettings),
    fileMenuSpec(paperDoc, project),
    editMenuSpec(project),
    markdownMenuSpec(settings),
    typstMenuSpec(settings),
    viewMenuSpec({ view, parser, highlight, paragraphNav, settings, windows, refresh: refreshChecks }),
  ];

  const install = coalesce(async () => {
    const next = specs();
    const built = await renderMenu(next);
    if (!windows) {
      await built.menu.setAsAppMenu();
    }
    const previous = rendered;
    rendered = built;
    shortcuts = shortcutsOf(next);
    await previous?.close();
  });

  await install();

  const onMenuButton = (event: MouseEvent): void => {
    event.preventDefault();
    event.stopPropagation();
    if (!rendered || !menuButton) {
      return;
    }
    const rect = menuButton.getBoundingClientRect();
    void rendered.menu.popup(new LogicalPosition(rect.left, rect.bottom + POPUP_OFFSET_PX));
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    const shortcut = shortcuts.find((candidate) => matchesAccelerator(event, candidate.accelerator));
    if (shortcut !== undefined) {
      event.preventDefault();
      shortcut.run();
    }
  };

  if (windows) {
    menuButton?.addEventListener("click", onMenuButton);
    window.addEventListener("keydown", onKeyDown);
  }

  const stopRecents = paperDoc.onRecentsChange(() => void install());
  const stopSession = paperDoc.onSessionChange(() => void install());
  const stopSettings = settings.onChange(refreshChecks);

  return () => {
    stopRecents();
    stopSession();
    stopSettings();
    if (windows) {
      menuButton?.removeEventListener("click", onMenuButton);
      window.removeEventListener("keydown", onKeyDown);
    }
  };
}
