import type { HighlightMode } from "./highlightMode";
import type { Choice } from "./menu/spec";
import type { Appearance, AppSettings, AssistantEffort, AssistantMode, DailyGoal, FontSize, HighlightColor, RhymePurity, RhymeSyllables, SettingsBinding } from "./settings";
import type { ViewMode } from "./viewMode";

export const VIEW_CHOICES: Choice<ViewMode>[] = [
  { value: "normal", id: "view-normal", text: "Normal" },
  { value: "typewriter", id: "view-typewriter", text: "Schreibmaschine" },
];

export const HIGHLIGHT_CHOICES: Choice<HighlightMode>[] = [
  { value: "none", id: "highlight-none", text: "Aus" },
  { value: "line", id: "highlight-line", text: "Zeile" },
  { value: "sentence", id: "highlight-sentence", text: "Satz" },
  { value: "paragraph", id: "highlight-paragraph", text: "Absatz" },
  { value: "headline", id: "highlight-headline", text: "Kapitel" },
];

export const FONT_CHOICES: Choice<FontSize>[] = [
  { value: "xs", id: "font-xs", text: "XS" },
  { value: "s", id: "font-s", text: "S" },
  { value: "m", id: "font-m", text: "M" },
  { value: "l", id: "font-l", text: "L" },
  { value: "xl", id: "font-xl", text: "XL" },
];

export const COLOR_CHOICES: Choice<HighlightColor>[] = [
  { value: "blue", id: "color-blue", text: "Blau" },
  { value: "orange", id: "color-orange", text: "Orange" },
  { value: "red", id: "color-red", text: "Rot" },
  { value: "pink", id: "color-pink", text: "Pink" },
  { value: "green", id: "color-green", text: "Grün" },
];

export const APPEARANCE_CHOICES: Choice<Appearance>[] = [
  { value: "system", id: "appearance-system", text: "Automatisch" },
  { value: "light", id: "appearance-light", text: "Hell" },
  { value: "dark", id: "appearance-dark", text: "Dunkel" },
];

export const DAILY_GOAL_CHOICES: Choice<DailyGoal>[] = [
  { value: 0, id: "daily-goal-off", text: "Aus" },
  { value: 250, id: "daily-goal-250", text: "250" },
  { value: 500, id: "daily-goal-500", text: "500" },
  { value: 1000, id: "daily-goal-1000", text: "1.000" },
  { value: 2000, id: "daily-goal-2000", text: "2.000" },
];

export const ASSISTANT_CHOICES: Choice<AssistantMode>[] = [
  { value: "off", id: "assistant-off", text: "Aus" },
  { value: "subscription", id: "assistant-subscription", text: "ChatGPT-Abo" },
  { value: "api", id: "assistant-api", text: "API-Schlüssel" },
];

export const EFFORT_CHOICES: Choice<AssistantEffort>[] = [
  { value: "", id: "effort-auto", text: "Automatisch" },
  { value: "low", id: "effort-low", text: "Niedrig" },
  { value: "medium", id: "effort-medium", text: "Mittel" },
  { value: "high", id: "effort-high", text: "Hoch" },
  { value: "xhigh", id: "effort-xhigh", text: "Sehr hoch" },
  { value: "max", id: "effort-max", text: "Maximal" },
];

/** The usual rhyme schemes; the writer may also use letters of their own. */
export const RHYME_SCHEME_CHOICES: Choice<string>[] = [
  { value: "", id: "scheme-auto", text: "Automatisch" },
  { value: "AABB", id: "scheme-aabb", text: "AABB" },
  { value: "ABAB", id: "scheme-abab", text: "ABAB" },
  { value: "ABBA", id: "scheme-abba", text: "ABBA" },
  { value: "AAAA", id: "scheme-aaaa", text: "AAAA" },
];

export const INNER_RHYME_CHOICES: Choice<boolean>[] = [
  { value: true, id: "inner-yes", text: "Ja" },
  { value: false, id: "inner-no", text: "Nein" },
];

export const RHYME_SYLLABLE_CHOICES: Choice<RhymeSyllables>[] = [
  { value: 1, id: "syllables-1", text: "1" },
  { value: 2, id: "syllables-2", text: "2" },
  { value: 3, id: "syllables-3", text: "3" },
  { value: 4, id: "syllables-4", text: "4 oder mehr" },
];

export const RHYME_PURITY_CHOICES: Choice<RhymePurity>[] = [
  { value: "pure", id: "purity-pure", text: "Nur saubere" },
  { value: "rough", id: "purity-rough", text: "Auch unsaubere" },
  { value: "vowels", id: "purity-vowels", text: "Auch nur Vokale" },
];

/** The settings that are simply on or off. */
type SwitchKey = {
  [K in keyof AppSettings]: AppSettings[K] extends boolean ? K : never;
}[keyof AppSettings];

export type SettingSwitch = {
  key: SwitchKey;
  text: string;
  hint?: string;
  accelerator?: string;
};

export function setSwitch(settings: SettingsBinding, key: SwitchKey, on: boolean): void {
  settings.update({ [key]: on } as Partial<AppSettings>);
}

/** Help while writing and revising, shared by the menu and the settings page. */
export const WRITING_SWITCHES: SettingSwitch[] = [
  { key: "spelling", text: "Rechtschreibung und Grammatik", hint: "Dein System prüft den Text und unterstreicht Fehler. Auf dem Mac zeigt ⌥↩ Vorschläge." },
  { key: "fillerWords", text: "Füllwörter", hint: "Markiert Wörter wie „eigentlich“ und „irgendwie“, auf Deutsch und Englisch." },
  { key: "repeatedWords", text: "Wortwiederholungen", hint: "Markiert Wörter, die kurz hintereinander wiederkehren." },
  { key: "longSentences", text: "Lange Sätze", hint: "Hinterlegt Sätze mit mehr als 25 Wörtern." },
  { key: "syllables", text: "Silben je Zeile", hint: "Zählt am Zeilenende mit, für Songtexte und Gedichte." },
  { key: "rhymeColors", text: "Reime in Farbe", hint: "Gibt den Wörtern einer Strophe, die sich reimen, dieselbe Farbe, auf Deutsch und Englisch." },
];

/** Rarely changed, so only the settings page shows it. */
export const WORD_SWITCHES: SettingSwitch[] = [
  { key: "crudeWords", text: "Derbe Wörter anbieten", hint: "Vulgäres und Schimpfwörter in Reimen und Synonymen, zum Beispiel für Hip-Hop." },
];

/** What surrounds the text; quick to reach in the menu as well. */
export const VIEW_SWITCHES: SettingSwitch[] = [
  { key: "formatted", text: "Formatierte Ansicht", hint: "Markdown und Typst gestaltet statt als reinen Quelltext zeigen.", accelerator: "Shift+CmdOrCtrl+M" },
  { key: "paragraphNav", text: "Absatzmarkierungen", hint: "Striche am rechten Rand springen zu Absätzen." },
  { key: "statusBar", text: "Statuszeile", hint: "Speicherort, Wörter, Redezeit, Tagesziel und Position." },
];

/** Rarely changed, so only the settings page shows them. */
export const FORMAT_SWITCHES: SettingSwitch[] = [
  { key: "markdownGraphic", text: "Tabellen und Codeblöcke als Grafik" },
  { key: "externalImages", text: "Bilder aus dem Internet laden", hint: "Der fremde Server erfährt dabei, dass du das Dokument öffnest." },
];
