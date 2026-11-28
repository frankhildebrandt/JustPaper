import type { PredefinedMenuItemOptions } from "@tauri-apps/api/menu";

export type ActionEntry = {
  kind: "action";
  id: string;
  text: string;
  accelerator?: string;
  enabled?: boolean;
  run?: () => void;
};

export type CheckEntry = {
  kind: "check";
  id: string;
  text: string;
  checked: boolean;
  run: () => void;
};

export type NativeEntry = {
  kind: "native";
  item: NonNullable<PredefinedMenuItemOptions["item"]>;
  text?: string;
};

export type SeparatorEntry = { kind: "separator" };

export type MenuEntry = ActionEntry | CheckEntry | NativeEntry | SeparatorEntry;

export type SubmenuSpec = {
  text: string;
  entries: MenuEntry[];
};

export type MenuShortcut = {
  accelerator: string;
  run: () => void;
};

export type Choice<T> = {
  value: T;
  id: string;
  text: string;
};

export const separator: SeparatorEntry = { kind: "separator" };

/**
 * Returns the keyboard shortcuts of every action that has an accelerator,
 * used where the native menu bar does not dispatch them (Windows popup).
 */
export function shortcutsOf(submenus: readonly SubmenuSpec[]): MenuShortcut[] {
  return submenus.flatMap((submenu) =>
    submenu.entries.flatMap((entry) =>
      entry.kind === "action" && entry.accelerator !== undefined && entry.run !== undefined
        ? [{ accelerator: entry.accelerator, run: entry.run }]
        : [],
    ),
  );
}

/**
 * Returns the checked state of every check entry by id.
 */
export function checkStates(submenus: readonly SubmenuSpec[]): Map<string, boolean> {
  return new Map(
    submenus.flatMap((submenu) =>
      submenu.entries.flatMap((entry) =>
        entry.kind === "check" ? [[entry.id, entry.checked] as const] : [],
      ),
    ),
  );
}

/**
 * Builds one check entry per choice; exactly the `current` one is checked.
 */
export function radioEntries<T>(
  choices: readonly Choice<T>[],
  current: T,
  select: (value: T) => void,
): CheckEntry[] {
  return choices.map((choice) => ({
    kind: "check",
    id: choice.id,
    text: choice.text,
    checked: choice.value === current,
    run: () => select(choice.value),
  }));
}
