import { LogicalPosition } from "@tauri-apps/api/dpi";
import { matchesAccelerator } from "./menu/accelerator";
import { coalesce } from "./menu/coalesce";
import { renderMenu, type RenderedMenu } from "./menu/renderMenu";
import { checkStates, runEntry, shortcutsOf, type MenuShortcut, type SubmenuSpec } from "./menu/spec";
import { isTauriRuntime } from "./runtime";
import { isWindowsChrome } from "./windowChrome";
import type { AppWindows } from "./windows/appWindows";

const POPUP_OFFSET_PX = 4;

type AppMenu = {
  /** Rebuilds the menu after its entries changed. */
  rebuild: () => void;
  /** Re-syncs the check marks only. */
  refreshChecks: () => void;
};

/**
 * Installs the native menu bar (macOS) or burger popup menu (Windows). macOS
 * has one menu bar for all windows, so only the focused window installs its
 * own; rebuilds never overlap. Chosen entries arrive by id and run in the
 * window that has the focus, no matter whose menu is still installed.
 */
export function bindAppMenu(
  specs: () => SubmenuSpec[],
  appWindows: Pick<AppWindows, "isFocused" | "onMenuEntry">,
): AppMenu {
  if (!isTauriRuntime()) {
    return { rebuild: () => undefined, refreshChecks: () => undefined };
  }
  const windows = isWindowsChrome();
  let rendered: RenderedMenu | null = null;
  let shortcuts: MenuShortcut[] = [];

  const install = coalesce(async () => {
    if (!windows && rendered !== null && !(await appWindows.isFocused())) {
      return;
    }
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

  if (windows) {
    bindBurgerMenu(() => rendered);
    window.addEventListener("keydown", (event) => {
      const shortcut = shortcuts.find((candidate) => matchesAccelerator(event, candidate.accelerator));
      if (shortcut !== undefined) {
        event.preventDefault();
        shortcut.run();
      }
    });
  }
  appWindows.onMenuEntry((id) => runEntry(specs(), id));
  void install();

  return {
    rebuild: () => void install(),
    refreshChecks: () => {
      for (const [id, checked] of checkStates(specs())) {
        void rendered?.checkItems.get(id)?.setChecked(checked);
      }
    },
  };
}

/**
 * Pops the menu up below the burger button.
 */
function bindBurgerMenu(current: () => RenderedMenu | null): void {
  const button = document.getElementById("app-menu-button");
  button?.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    const rect = button.getBoundingClientRect();
    void current()?.menu.popup(new LogicalPosition(rect.left, rect.bottom + POPUP_OFFSET_PX));
  });
}
