import { MARKDOWN_FEATURE_LABELS, MARKDOWN_SEPARATOR_BEFORE } from "../markdown/menu";
import type { SettingsBinding } from "../settings";
import {
  APPEARANCE_CHOICES,
  COLOR_CHOICES,
  FONT_CHOICES,
  HIGHLIGHT_CHOICES,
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
    ],
  };
}

/**
 * Describes the Editor section: layout, focus highlight, and helpers around the text.
 */
export function editorSection(settings: SettingsBinding): SettingsSection {
  const current = settings.get();
  return {
    id: "editor",
    title: "Editor",
    groups: [
      {
        fields: [
          choiceField("view-mode", "Ansicht", VIEW_CHOICES, current.viewMode, (viewMode) => settings.update({ viewMode })),
          choiceField("highlight-mode", "Hervorhebung", HIGHLIGHT_CHOICES, current.highlightMode, (highlightMode) => settings.update({ highlightMode })),
        ],
      },
      {
        fields: [
          {
            kind: "toggle",
            id: "formatted",
            label: "Formatierte Ansicht",
            hint: "Markdown und Typst gestaltet statt als reinen Quelltext zeigen.",
            checked: current.formatted,
            set: (formatted) => settings.update({ formatted }),
          },
          {
            kind: "toggle",
            id: "paragraph-nav",
            label: "Absatzmarkierungen",
            hint: "Striche am rechten Rand springen zu Absätzen.",
            checked: current.paragraphNav,
            set: (paragraphNav) => settings.update({ paragraphNav }),
          },
          {
            kind: "toggle",
            id: "status-bar",
            label: "Statuszeile",
            checked: current.statusBar,
            set: (statusBar) => settings.update({ statusBar }),
          },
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
    set: (markdownGraphic) => settings.update({ markdownGraphic }),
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
        (id, enabled) =>
          settings.update({ markdownFeatures: { ...settings.get().markdownFeatures, [id]: enabled } }),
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
      (id, enabled) =>
        settings.update({ typstFeatures: { ...settings.get().typstFeatures, [id]: enabled } }),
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
