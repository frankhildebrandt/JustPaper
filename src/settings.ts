import type { HighlightMode } from "./highlightMode";
import { DEFAULT_MARKDOWN_FEATURES, type MarkdownFeatures } from "./markdown/features";
import type { Choice } from "./menu/spec";
import {
  APPEARANCE_CHOICES,
  COLOR_CHOICES,
  FONT_CHOICES,
  HIGHLIGHT_CHOICES,
  VIEW_CHOICES,
} from "./settingsChoices";
import { DEFAULT_TYPST_FEATURES, type TypstFeatures } from "./typst/features";
import type { ViewMode } from "./viewMode";

export type FontSize = "xs" | "s" | "m" | "l" | "xl";
export type HighlightColor = "blue" | "orange" | "red" | "pink" | "green";
export type Appearance = "system" | "light" | "dark";

export type AppSettings = {
  fontSize: FontSize;
  highlightColor: HighlightColor;
  appearance: Appearance;
  viewMode: ViewMode;
  /** Styled Markdown and Typst versus their raw source. */
  formatted: boolean;
  highlightMode: HighlightMode;
  paragraphNav: boolean;
  statusBar: boolean;
  markdownFeatures: MarkdownFeatures;
  markdownGraphic: boolean;
  typstFeatures: TypstFeatures;
  autoCheckUpdates: boolean;
  autoInstallUpdates: boolean;
};

export const DEFAULT_SETTINGS: Readonly<AppSettings> = {
  fontSize: "m",
  highlightColor: "blue",
  appearance: "system",
  viewMode: "normal",
  formatted: true,
  highlightMode: "none",
  paragraphNav: true,
  statusBar: true,
  markdownFeatures: { ...DEFAULT_MARKDOWN_FEATURES },
  markdownGraphic: false,
  typstFeatures: { ...DEFAULT_TYPST_FEATURES },
  autoCheckUpdates: true,
  autoInstallUpdates: false,
};

export const SETTINGS_STORAGE_KEY = "justpaper.settings";

function storedChoice<T>(value: unknown, choices: readonly Choice<T>[], fallback: T): T {
  return choices.find((choice) => choice.value === value)?.value ?? fallback;
}

function storedBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

/** Preserve defaults for new features and ignore obsolete or malformed flags. */
function storedFeatures<K extends string>(
  value: unknown,
  defaults: Record<K, boolean>,
): Record<K, boolean> {
  const features = { ...defaults };
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const id in features) {
      features[id] = storedBoolean(record[id], defaults[id]);
    }
  }
  return features;
}

function loadSettings(): AppSettings {
  let saved: Record<string, unknown> = {};
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    const parsed: unknown = raw && JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      saved = parsed as Record<string, unknown>;
    }
  } catch {
    // Storage may be unavailable or contain malformed JSON.
  }
  const defaults = DEFAULT_SETTINGS;
  return {
    fontSize: storedChoice(saved.fontSize, FONT_CHOICES, defaults.fontSize),
    highlightColor: storedChoice(saved.highlightColor, COLOR_CHOICES, defaults.highlightColor),
    appearance: storedChoice(saved.appearance, APPEARANCE_CHOICES, defaults.appearance),
    viewMode: storedChoice(saved.viewMode, VIEW_CHOICES, defaults.viewMode),
    formatted: storedBoolean(saved.formatted, defaults.formatted),
    highlightMode: storedChoice(saved.highlightMode, HIGHLIGHT_CHOICES, defaults.highlightMode),
    paragraphNav: storedBoolean(saved.paragraphNav, defaults.paragraphNav),
    statusBar: storedBoolean(saved.statusBar, defaults.statusBar),
    markdownFeatures: storedFeatures(saved.markdownFeatures, defaults.markdownFeatures),
    markdownGraphic: storedBoolean(saved.markdownGraphic, defaults.markdownGraphic),
    typstFeatures: storedFeatures(saved.typstFeatures, defaults.typstFeatures),
    autoCheckUpdates: storedBoolean(saved.autoCheckUpdates, defaults.autoCheckUpdates),
    autoInstallUpdates: storedBoolean(saved.autoInstallUpdates, defaults.autoInstallUpdates),
  };
}

function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Settings persistence is best-effort in restricted/private WebViews.
  }
}

/** One optional effect per setting, run whenever its value changes. */
type SettingsEffects = { [K in keyof AppSettings]?: (value: AppSettings[K]) => void };

export type SettingsBinding = {
  get: () => AppSettings;
  update: (patch: Partial<AppSettings>) => void;
  /** Adopts settings that another window saved. */
  reload: () => void;
  onChange: (listener: (settings: AppSettings) => void) => () => void;
};

/**
 * Loads settings, applies them, and persists later changes. Every change is
 * reported to `onChange` listeners, so menus and the settings page stay in sync.
 */
export function bindSettings(
  applyTheme: (settings: AppSettings) => void,
  effects: SettingsEffects,
): SettingsBinding {
  let current = loadSettings();
  const listeners = new Set<(settings: AppSettings) => void>();

  const runEffect = <K extends keyof AppSettings>(key: K): void => {
    effects[key]?.(current[key]);
  };
  const adopt = (next: AppSettings): void => {
    const keys = Object.keys(next) as (keyof AppSettings)[];
    const changed = keys.filter((key) => !sameValue(current[key], next[key]));
    current = next;
    applyTheme(current);
    changed.forEach(runEffect);
    for (const listener of listeners) {
      listener(current);
    }
  };

  applyTheme(current);
  (Object.keys(current) as (keyof AppSettings)[]).forEach(runEffect);

  return {
    get: () => current,
    update: (patch) => {
      const next = { ...current, ...patch };
      saveSettings(next);
      adopt(next);
    },
    reload: () => {
      const stored = loadSettings();
      if (!sameValue(stored, current)) {
        adopt(stored);
      }
    },
    onChange: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Compares setting values; feature sets are flat JSON records in fixed order. */
function sameValue(a: unknown, b: unknown): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}
