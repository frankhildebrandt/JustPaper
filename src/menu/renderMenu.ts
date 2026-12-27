import {
  CheckMenuItem,
  Menu,
  MenuItem,
  PredefinedMenuItem,
  Submenu,
} from "@tauri-apps/api/menu";
import type { MenuEntry, SubmenuSpec } from "./spec";

type Closable = { close: () => Promise<void> };
type NativeItem = MenuItem | CheckMenuItem | PredefinedMenuItem;

export type RenderedMenu = {
  menu: Menu;
  checkItems: Map<string, CheckMenuItem>;
  close: () => Promise<void>;
};

async function renderEntry(
  entry: MenuEntry,
  checkItems: Map<string, CheckMenuItem>,
): Promise<NativeItem> {
  switch (entry.kind) {
    case "separator":
      return PredefinedMenuItem.new({ item: "Separator" });
    case "native":
      return PredefinedMenuItem.new({ item: entry.item, text: entry.text });
    case "check": {
      const item = await CheckMenuItem.new({
        id: entry.id,
        text: entry.text,
        accelerator: entry.accelerator,
        checked: entry.checked,
      });
      checkItems.set(entry.id, item);
      return item;
    }
    case "action":
      return MenuItem.new({
        id: entry.id,
        text: entry.text,
        accelerator: entry.accelerator,
        enabled: entry.enabled,
      });
  }
}

/**
 * Creates native menu resources for `submenus`. The items carry only their
 * ids; the native side sends a chosen id to the focused window. `close` frees every resource
 * of this build so replaced menus do not pile up in the Tauri resource table.
 */
export async function renderMenu(submenus: readonly SubmenuSpec[]): Promise<RenderedMenu> {
  const checkItems = new Map<string, CheckMenuItem>();
  const resources: Closable[] = [];
  const rendered: Submenu[] = [];
  for (const spec of submenus) {
    const items = await Promise.all(spec.entries.map((entry) => renderEntry(entry, checkItems)));
    resources.push(...items);
    const submenu = await Submenu.new({ text: spec.text, items });
    resources.push(submenu);
    rendered.push(submenu);
  }
  const menu = await Menu.new({ items: rendered });
  resources.push(menu);
  return {
    menu,
    checkItems,
    close: async () => {
      await Promise.all(resources.map((resource) => resource.close().catch(() => undefined)));
    },
  };
}
