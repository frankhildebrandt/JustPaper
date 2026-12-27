import { LogicalPosition } from "@tauri-apps/api/dpi";
import { Menu } from "@tauri-apps/api/menu";
import type { MenuEntry } from "./spec";

/** A point in the window, in CSS pixels. */
export type MenuPoint = { x: number; y: number };

let previous: Menu | undefined;

/**
 * Shows `entries` as a native menu at a point of this window. A menu is freed
 * only when the next one opens, because its choice may arrive after it closed.
 */
export async function popUpMenu(entries: readonly MenuEntry[], at: MenuPoint): Promise<void> {
  const menu = await Menu.new({ items: entries.map(menuItem) });
  void previous?.close();
  previous = menu;
  await menu.popup(new LogicalPosition(at.x, at.y));
}

/**
 * Leaves out the entry's id: the system gives every item one of its own, so
 * freeing the previous menu cannot disconnect the choices of this one.
 */
function menuItem(entry: MenuEntry) {
  switch (entry.kind) {
    case "separator":
      return { item: "Separator" as const };
    case "native":
      return { item: entry.item, text: entry.text };
    default:
      return { text: entry.text, enabled: entry.kind === "check" || entry.enabled, action: entry.run };
  }
}
