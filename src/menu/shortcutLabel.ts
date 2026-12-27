const MAC_SYMBOLS: Record<string, string> = {
  ctrl: "⌃",
  alt: "⌥",
  shift: "⇧",
  cmdorctrl: "⌘",
  cmd: "⌘",
};
const MAC_ORDER = ["⌃", "⌥", "⇧", "⌘"];
const WINDOWS_NAMES: Record<string, string> = {
  ctrl: "Strg",
  cmdorctrl: "Strg",
  alt: "Alt",
  shift: "Umschalt",
};
const KEY_LABELS: Record<string, string> = {
  left: "←",
  right: "→",
  enter: "↩",
  numpadadd: "+",
};

/**
 * Formats an accelerator the way the platform's menus show it: "⇧⌘P" on
 * macOS and "Strg+Umschalt+P" elsewhere.
 */
export function shortcutLabel(accelerator: string, windows: boolean): string {
  const parts = accelerator.split("+");
  const key = parts[parts.length - 1];
  const modifiers = parts.slice(0, -1).map((part) => part.toLowerCase());
  const keyLabel = KEY_LABELS[key.toLowerCase()] ?? key.toUpperCase();
  if (windows) {
    const names = modifiers.map((name) => WINDOWS_NAMES[name] ?? name);
    return [...names.sort(byControlFirst), keyLabel].join("+");
  }
  const symbols = modifiers.map((name) => MAC_SYMBOLS[name] ?? name);
  return symbols.sort((a, b) => MAC_ORDER.indexOf(a) - MAC_ORDER.indexOf(b)).join("") + keyLabel;
}

function byControlFirst(a: string, b: string): number {
  return Number(b === WINDOWS_NAMES.ctrl) - Number(a === WINDOWS_NAMES.ctrl);
}
