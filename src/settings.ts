import type { HighlightMode } from "./highlightMode";
import {
  DEFAULT_MARKDOWN_FEATURES,
  type MarkdownFeature,
  type MarkdownFeatures,
} from "./markdown/features";
import type { Choice } from "./menu/spec";
import {
  APPEARANCE_CHOICES,
  COLOR_CHOICES,
  FONT_CHOICES,
  HIGHLIGHT_CHOICES,
  PARSER_CHOICES,
  VIEW_CHOICES,
} from "./settingsChoices";
import type { ParserMode } from "./parserMode";
import { DEFAULT_TYPST_FEATURES, type TypstFeature, type TypstFeatures } from "./typst/features";
import type { ViewMode } from "./viewMode";

export type FontSize = "xs" | "s" | "m" | "l" | "xl";
export type HighlightColor = "blue" | "orange" | "red" | "pink" | "green";
export type Appearance = "light" | "dark";

export type AppSettings = {
  fontSize: FontSize;
  highlightColor: HighlightColor;
  appearance: Appearance;
  viewMode: ViewMode;
  parserMode: ParserMode;
  highlightMode: HighlightMode;
  markdownFeatures: MarkdownFeatures;
  markdownGraphic: boolean;
  typstFeatures: TypstFeatures;
  autoCheckUpdates: boolean;
  autoInstallUpdates: boolean;
};

const DEFAULT_SETTINGS: AppSettings = {
  fontSize: "l",
  highlightColor: "blue",
  appearance: "light",
  viewMode: "typewriter",
  parserMode: "plain",
  highlightMode: "none",
  markdownFeatures: { ...DEFAULT_MARKDOWN_FEATURES },
  markdownGraphic: false,
  typstFeatures: { ...DEFAULT_TYPST_FEATURES },
  autoCheckUpdates: true,
  autoInstallUpdates: false,
};

const SETTINGS_STORAGE_KEY = "justpaper.settings";

const FONT_SIZE_SCALE: Record<FontSize, number> = {
  xs: 0.45,
  s: 0.58,
  m: 0.73,
  l: 1,
  xl: 1.37,
};

type ThemeRoot = Pick<HTMLElement, "setAttribute">;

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
    parserMode: storedChoice(saved.parserMode, PARSER_CHOICES, defaults.parserMode),
    highlightMode: storedChoice(saved.highlightMode, HIGHLIGHT_CHOICES, defaults.highlightMode),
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

/** Returns the auto-fit multiplier for a named font size. L is 1. */
export function fontSizeScale(size: FontSize): number {
  return FONT_SIZE_SCALE[size];
}

function applyTheme(root: ThemeRoot, settings: AppSettings): void {
  root.setAttribute("data-theme", settings.appearance);
  root.setAttribute("data-accent", settings.highlightColor);
}

type SettingsApply = {
  fontSize: (size: FontSize) => void;
  viewMode: (mode: ViewMode) => void;
  parserMode: (mode: ParserMode) => void;
  highlightMode: (mode: HighlightMode) => void;
  markdownFeatures: (features: MarkdownFeatures) => void;
  markdownGraphic: (enabled: boolean) => void;
  typstFeatures: (features: TypstFeatures) => void;
};

export type SettingsBinding = {
  get: () => AppSettings;
  setFontSize: (size: FontSize) => void;
  setHighlightColor: (color: HighlightColor) => void;
  setAppearance: (appearance: Appearance) => void;
  setViewMode: (mode: ViewMode) => void;
  setParserMode: (mode: ParserMode) => void;
  setHighlightMode: (mode: HighlightMode) => void;
  setMarkdownFeature: (id: MarkdownFeature, enabled: boolean) => void;
  setMarkdownGraphic: (enabled: boolean) => void;
  setTypstFeature: (id: TypstFeature, enabled: boolean) => void;
  setAutoCheckUpdates: (enabled: boolean) => void;
  setAutoInstallUpdates: (enabled: boolean) => void;
  onChange: (listener: (settings: AppSettings) => void) => () => void;
};

/**
 * Loads settings, applies them, and persists later changes. Every change is
 * reported to `onChange` listeners, so menus and the settings page stay in sync.
 */
export function bindSettings(root: ThemeRoot, apply: SettingsApply): SettingsBinding {
  let current = loadSettings();
  applyTheme(root, current);
  apply.fontSize(current.fontSize);
  apply.viewMode(current.viewMode);
  apply.parserMode(current.parserMode);
  apply.highlightMode(current.highlightMode);
  apply.markdownFeatures(current.markdownFeatures);
  apply.markdownGraphic(current.markdownGraphic);
  apply.typstFeatures(current.typstFeatures);

  const listeners = new Set<(settings: AppSettings) => void>();
  const commit = (next: AppSettings, effect: () => void = () => undefined): void => {
    current = next;
    saveSettings(current);
    applyTheme(root, current);
    effect();
    for (const listener of listeners) {
      listener(current);
    }
  };

  return {
    get: () => current,
    setFontSize: (fontSize) => {
      commit({ ...current, fontSize }, () => apply.fontSize(fontSize));
    },
    setHighlightColor: (highlightColor) => {
      commit({ ...current, highlightColor });
    },
    setAppearance: (appearance) => {
      commit({ ...current, appearance });
    },
    setViewMode: (viewMode) => {
      commit({ ...current, viewMode }, () => apply.viewMode(viewMode));
    },
    setParserMode: (parserMode) => {
      commit({ ...current, parserMode }, () => apply.parserMode(parserMode));
    },
    setHighlightMode: (highlightMode) => {
      commit({ ...current, highlightMode }, () => apply.highlightMode(highlightMode));
    },
    setMarkdownFeature: (id, enabled) => {
      const markdownFeatures = { ...current.markdownFeatures, [id]: enabled };
      commit({ ...current, markdownFeatures }, () => apply.markdownFeatures(markdownFeatures));
    },
    setMarkdownGraphic: (enabled) => {
      commit({ ...current, markdownGraphic: enabled }, () => apply.markdownGraphic(enabled));
    },
    setTypstFeature: (id, enabled) => {
      const typstFeatures = { ...current.typstFeatures, [id]: enabled };
      commit({ ...current, typstFeatures }, () => apply.typstFeatures(typstFeatures));
    },
    setAutoCheckUpdates: (autoCheckUpdates) => {
      commit({ ...current, autoCheckUpdates });
    },
    setAutoInstallUpdates: (autoInstallUpdates) => {
      commit({ ...current, autoInstallUpdates });
    },
    onChange: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
