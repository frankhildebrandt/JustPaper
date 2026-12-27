import type { SettingsBinding } from "../settings";
import {
  APPEARANCE_CHOICES,
  COLOR_CHOICES,
  DAILY_GOAL_CHOICES,
  FONT_CHOICES,
  FORMAT_SWITCHES,
  HIGHLIGHT_CHOICES,
  RHYME_SWITCHES,
  setSwitch,
  VIEW_CHOICES,
  VIEW_SWITCHES,
  WRITING_SWITCHES,
  type SettingSwitch,
} from "../settingsChoices";
import { choiceField, type SettingsSection, type ToggleField } from "./fields";

/**
 * Describes the Writing section: how the sheet moves, what stays in focus,
 * how much to write per day, which help is shown in the text, and which rhymes
 * are offered.
 */
export function writingSection(settings: SettingsBinding): SettingsSection {
  const current = settings.get();
  return {
    id: "writing",
    title: "Schreiben",
    groups: [
      {
        fields: [
          choiceField("view-mode", "Ansicht", VIEW_CHOICES, current.viewMode, (viewMode) => settings.update({ viewMode })),
          choiceField("highlight-mode", "Fokus", HIGHLIGHT_CHOICES, current.highlightMode, (highlightMode) => settings.update({ highlightMode })),
          choiceField("daily-goal", "Tagesziel in Wörtern", DAILY_GOAL_CHOICES, current.dailyGoal, (dailyGoal) => settings.update({ dailyGoal })),
        ],
      },
      { title: "Hilfen im Text", fields: switchFields(settings, WRITING_SWITCHES) },
      { fields: switchFields(settings, RHYME_SWITCHES) },
    ],
  };
}

/**
 * Describes the Appearance section: theme, accent, font size, and what is
 * shown around and instead of the source text.
 */
export function appearanceSection(settings: SettingsBinding): SettingsSection {
  const current = settings.get();
  return {
    id: "appearance",
    title: "Darstellung",
    groups: [
      {
        fields: [
          choiceField("appearance", "Erscheinungsbild", APPEARANCE_CHOICES, current.appearance, (appearance) => settings.update({ appearance })),
          choiceField(
            "accent",
            "Akzentfarbe",
            COLOR_CHOICES,
            current.highlightColor,
            (highlightColor) => settings.update({ highlightColor }),
            (color) => `var(--accent-${color})`,
          ),
          choiceField("font-size", "Schriftgröße", FONT_CHOICES, current.fontSize, (fontSize) => settings.update({ fontSize })),
        ],
      },
      { fields: switchFields(settings, [...VIEW_SWITCHES, ...FORMAT_SWITCHES]) },
    ],
  };
}

function switchFields(settings: SettingsBinding, switches: readonly SettingSwitch[]): ToggleField[] {
  return switches.map(({ key, text, hint }) => ({
    kind: "toggle",
    id: key,
    label: text,
    hint,
    checked: settings.get()[key],
    set: (on) => setSwitch(settings, key, on),
  }));
}
