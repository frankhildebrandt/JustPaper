import { MARKDOWN_FEATURE_LABELS, MARKDOWN_SEPARATOR_BEFORE } from "../markdown/menu";
import type { SettingsBinding } from "../settings";
import {
  APPEARANCE_CHOICES,
  COLOR_CHOICES,
  FONT_CHOICES,
  HIGHLIGHT_CHOICES,
  PARSER_CHOICES,
  VIEW_CHOICES,
} from "../settingsChoices";
import { TYPST_FEATURE_LABELS, TYPST_SEPARATOR_BEFORE } from "../typst/menu";
import { choiceField, type SettingsGroup, type SettingsSection, type ToggleField } from "./fields";

type FeatureLabel<T extends string> = { id: T; text: string };

/**
 * Describes the Appearance section: theme, accent, and font size.
 */
export function appearanceSection(settings: SettingsBinding): SettingsSection {
  const current = settings.get();
  return {
    id: "appearance",
    title: "Darstellung",
    groups: [
      {
        fields: [
          choiceField("appearance", "Erscheinungsbild", APPEARANCE_CHOICES, current.appearance, settings.setAppearance),
          choiceField(
            "accent",
            "Akzentfarbe",
            COLOR_CHOICES,
            current.highlightColor,
            settings.setHighlightColor,
            (color) => `var(--accent-${color})`,
          ),
          choiceField("font-size", "Schriftgröße", FONT_CHOICES, current.fontSize, settings.setFontSize),
        ],
      },
    ],
  };
}

/**
 * Describes the Editor section: layout, parser mode, and focus highlight.
 */
export function editorSection(settings: SettingsBinding): SettingsSection {
  const current = settings.get();
  return {
    id: "editor",
    title: "Editor",
    groups: [
      {
        fields: [
          choiceField("view-mode", "Ansicht", VIEW_CHOICES, current.viewMode, settings.setViewMode),
          choiceField("parser-mode", "Modus", PARSER_CHOICES, current.parserMode, settings.setParserMode),
          choiceField("highlight-mode", "Hervorhebung", HIGHLIGHT_CHOICES, current.highlightMode, settings.setHighlightMode),
        ],
      },
    ],
  };
}

/**
 * Describes the Markdown section: graphic rendering and per-feature toggles.
 */
export function markdownSection(settings: SettingsBinding): SettingsSection {
  const current = settings.get();
  const graphic: ToggleField = {
    kind: "toggle",
    id: "markdown-graphic",
    label: "Grafisch",
    hint: "Tabellen und Codeblöcke als Grafik darstellen.",
    checked: current.markdownGraphic,
    set: settings.setMarkdownGraphic,
  };
  return {
    id: "markdown",
    title: "Markdown",
    groups: [
      { fields: [graphic] },
      ...featureGroups(
        "markdown",
        MARKDOWN_FEATURE_LABELS,
        MARKDOWN_SEPARATOR_BEFORE,
        ["Auszeichnung", "Blöcke & Medien"],
        current.markdownFeatures,
        settings.setMarkdownFeature,
      ),
    ],
  };
}

/**
 * Describes the Typst section of per-feature toggles.
 */
export function typstSection(settings: SettingsBinding): SettingsSection {
  return {
    id: "typst",
    title: "Typst",
    groups: featureGroups(
      "typst",
      TYPST_FEATURE_LABELS,
      TYPST_SEPARATOR_BEFORE,
      ["Auszeichnung", "Struktur & Code"],
      settings.get().typstFeatures,
      settings.setTypstFeature,
    ),
  };
}

/**
 * Splits feature toggles into two titled groups at `separatorBefore`, the
 * same place the menu draws its separator.
 */
function featureGroups<T extends string>(
  prefix: string,
  labels: readonly FeatureLabel<T>[],
  separatorBefore: T,
  titles: readonly [string, string],
  enabled: Record<T, boolean>,
  set: (id: T, enabled: boolean) => void,
): SettingsGroup[] {
  const split = labels.findIndex(({ id }) => id === separatorBefore);
  const toggle = ({ id, text }: FeatureLabel<T>): ToggleField => ({
    kind: "toggle",
    id: `${prefix}-${id}`,
    label: text,
    checked: enabled[id],
    set: (checked) => set(id, checked),
  });
  return [
    { title: titles[0], fields: labels.slice(0, split).map(toggle) },
    { title: titles[1], fields: labels.slice(split).map(toggle) },
  ];
}
