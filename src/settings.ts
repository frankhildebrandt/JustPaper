import type { Access, Effort } from "./assistant/assistantPort";
import { parseScheme } from "./assistant/rhymeOrder";
import type { HighlightMode } from "./highlightMode";
import type { Choice } from "./menu/spec";
import {
  APPEARANCE_CHOICES,
  ASSISTANT_CHOICES,
  COLOR_CHOICES,
  DAILY_GOAL_CHOICES,
  EFFORT_CHOICES,
  FONT_CHOICES,
  HIGHLIGHT_CHOICES,
  RHYME_PURITY_CHOICES,
  RHYME_SYLLABLE_CHOICES,
  VIEW_CHOICES,
} from "./settingsChoices";
import type { ViewMode } from "./viewMode";

export type FontSize = "xs" | "s" | "m" | "l" | "xl";
export type HighlightColor = "blue" | "orange" | "red" | "pink" | "green";
export type Appearance = "system" | "light" | "dark";
/** Words to write per day; 0 means no goal. */
export type DailyGoal = 0 | 250 | 500 | 1000 | 2000;
export type AssistantMode = "off" | Access;

/** How long the AI thinks; empty leaves it to JustPaper. */
export type AssistantEffort = Effort | "";

/** How many syllables rhyme, from the stressed vowel on; 4 stands for more as well. */
export type RhymeSyllables = 1 | 2 | 3 | 4;

/** The loosest rhymes that will do: pure, off by a sound, or only alike in their vowels. */
export type RhymePurity = "pure" | "rough" | "vowels";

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
  markdownGraphic: boolean;
  externalImages: boolean;
  /** Spelling and grammar marks of the operating system. */
  spelling: boolean;
  fillerWords: boolean;
  repeatedWords: boolean;
  longSentences: boolean;
  /** Syllable count beside every line, for lyrics and verse. */
  syllables: boolean;
  /** One color for the words of a stanza that rhyme. */
  rhymeColors: boolean;
  dailyGoal: DailyGoal;
  /** Whether rhymes and synonyms include vulgar words and insults. */
  crudeWords: boolean;
  /** Whether and through which account the AI may be asked. */
  assistant: AssistantMode;
  /** The name of a model; empty leaves it to Codex. */
  assistantModel: string;
  assistantEffort: AssistantEffort;
  /** The last choices for putting a passage into rhyme; an empty scheme leaves it to the AI. */
  rhymeScheme: string;
  innerRhymes: boolean;
  rhymeSyllables: RhymeSyllables;
  rhymePurity: RhymePurity;
  autoCheckUpdates: boolean;
  autoInstallUpdates: boolean;
};

export const DEFAULT_SETTINGS: Readonly<AppSettings> = {
  fontSize: "m",
  highlightColor: "blue",
  appearance: "system",
  viewMode: "typewriter",
  formatted: true,
  highlightMode: "none",
  paragraphNav: true,
  statusBar: true,
  markdownGraphic: false,
  externalImages: false,
  spelling: true,
  fillerWords: false,
  repeatedWords: false,
  longSentences: false,
  syllables: false,
  rhymeColors: false,
  dailyGoal: 0,
  crudeWords: false,
  assistant: "off",
  assistantModel: "",
  assistantEffort: "",
  rhymeScheme: "",
  innerRhymes: false,
  rhymeSyllables: 2,
  rhymePurity: "rough",
  autoCheckUpdates: true,
  autoInstallUpdates: false,
};

const SETTINGS_STORAGE_KEY = "justpaper.settings";

function storedChoice<T>(value: unknown, choices: readonly Choice<T>[], fallback: T): T {
  return choices.find((choice) => choice.value === value)?.value ?? fallback;
}

function storedBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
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
    markdownGraphic: storedBoolean(saved.markdownGraphic, defaults.markdownGraphic),
    externalImages: storedBoolean(saved.externalImages, defaults.externalImages),
    spelling: storedBoolean(saved.spelling, defaults.spelling),
    fillerWords: storedBoolean(saved.fillerWords, defaults.fillerWords),
    repeatedWords: storedBoolean(saved.repeatedWords, defaults.repeatedWords),
    longSentences: storedBoolean(saved.longSentences, defaults.longSentences),
    syllables: storedBoolean(saved.syllables, defaults.syllables),
    rhymeColors: storedBoolean(saved.rhymeColors, defaults.rhymeColors),
    dailyGoal: storedChoice(saved.dailyGoal, DAILY_GOAL_CHOICES, defaults.dailyGoal),
    crudeWords: storedBoolean(saved.crudeWords, defaults.crudeWords),
    assistant: storedChoice(saved.assistant, ASSISTANT_CHOICES, defaults.assistant),
    assistantModel: typeof saved.assistantModel === "string" ? saved.assistantModel : defaults.assistantModel,
    assistantEffort: storedChoice(saved.assistantEffort, EFFORT_CHOICES, defaults.assistantEffort),
    rhymeScheme: (typeof saved.rhymeScheme === "string" && parseScheme(saved.rhymeScheme)) || defaults.rhymeScheme,
    innerRhymes: storedBoolean(saved.innerRhymes, defaults.innerRhymes),
    rhymeSyllables: storedChoice(saved.rhymeSyllables, RHYME_SYLLABLE_CHOICES, defaults.rhymeSyllables),
    rhymePurity: storedChoice(saved.rhymePurity, RHYME_PURITY_CHOICES, defaults.rhymePurity),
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
    const changed = settingKeys(next).filter((key) => current[key] !== next[key]);
    current = next;
    applyTheme(current);
    changed.forEach(runEffect);
    for (const listener of listeners) {
      listener(current);
    }
  };

  applyTheme(current);
  settingKeys(current).forEach(runEffect);

  return {
    get: () => current,
    update: (patch) => {
      const next = { ...current, ...patch };
      saveSettings(next);
      adopt(next);
    },
    reload: () => {
      const stored = loadSettings();
      if (settingKeys(stored).some((key) => stored[key] !== current[key])) {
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

function settingKeys(settings: AppSettings): (keyof AppSettings)[] {
  return Object.keys(settings) as (keyof AppSettings)[];
}
