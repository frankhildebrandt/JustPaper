import type { AppSettings } from "./settings";

const DARK_QUERY = "(prefers-color-scheme: dark)";

/**
 * Applies appearance, accent, and font size to the root element and follows
 * the system appearance while the setting says so.
 */
export function bindTheme(root: HTMLElement): (settings: AppSettings) => void {
  const systemDark = window.matchMedia(DARK_QUERY);
  let current: AppSettings | undefined;

  const apply = (): void => {
    if (!current) return;
    const { appearance, highlightColor, fontSize } = current;
    const system = systemDark.matches ? "dark" : "light";
    root.dataset.theme = appearance === "system" ? system : appearance;
    root.dataset.accent = highlightColor;
    root.dataset.fontSize = fontSize;
  };
  systemDark.addEventListener("change", apply);

  return (settings) => {
    current = settings;
    apply();
  };
}
