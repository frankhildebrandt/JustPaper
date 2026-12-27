import type { PaletteItem } from "../palette";
import { shortcutLabel } from "./shortcutLabel";
import type { SubmenuSpec } from "./spec";

type Command = { item: PaletteItem; run: () => void };

/**
 * Turns every runnable menu entry into a palette command such as
 * "Datei: Neu", with its shortcut and a check mark for active options.
 */
export function menuCommands(submenus: readonly SubmenuSpec[], windows: boolean): Command[] {
  return submenus.flatMap((submenu) =>
    submenu.entries.flatMap((entry): Command[] => {
      if ((entry.kind !== "action" && entry.kind !== "check") || entry.run === undefined) {
        return [];
      }
      const accelerator = entry.accelerator && shortcutLabel(entry.accelerator, windows);
      const checked = entry.kind === "check" && entry.checked ? "✓" : undefined;
      const title = `${submenu.text}: ${entry.text}`;
      return [{ item: { id: entry.id, title, shortcut: checked ?? accelerator }, run: entry.run }];
    }),
  );
}
