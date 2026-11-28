import type { HighlightMode, HighlightModeBinding } from "../highlightMode";
import type { ParagraphNavBinding } from "../paragraphNav";
import type { ParserMode, ParserModeBinding } from "../parserMode";
import type { Appearance, FontSize, HighlightColor, SettingsBinding } from "../settings";
import type { ViewMode, ViewModeBinding } from "../viewMode";
import { toggleNativeFullscreen } from "../windowChrome";
import { radioEntries, separator, type Choice, type SubmenuSpec } from "./spec";

const VIEW_CHOICES: Choice<ViewMode>[] = [
  { value: "normal", id: "view-normal", text: "Normal" },
  { value: "typewriter", id: "view-typewriter", text: "Schreibmaschine" },
];

const PARSER_CHOICES: Choice<ParserMode>[] = [
  { value: "plain", id: "parser-plain", text: "Nur Text" },
  { value: "markdownEdit", id: "parser-markdown-edit", text: "Markdown Edit" },
  { value: "markdownView", id: "parser-markdown-view", text: "Markdown View" },
  { value: "typstEdit", id: "parser-typst-edit", text: "Typst Edit" },
  { value: "typstView", id: "parser-typst-view", text: "Typst View" },
];

const HIGHLIGHT_CHOICES: Choice<HighlightMode>[] = [
  { value: "none", id: "highlight-none", text: "Kein Highlight" },
  { value: "paragraph", id: "highlight-paragraph", text: "Absatz" },
  { value: "sentence", id: "highlight-sentence", text: "Satz" },
  { value: "headline", id: "highlight-headline", text: "Überschrift" },
];

const FONT_CHOICES: Choice<FontSize>[] = [
  { value: "xs", id: "font-xs", text: "XS" },
  { value: "s", id: "font-s", text: "S" },
  { value: "m", id: "font-m", text: "M" },
  { value: "l", id: "font-l", text: "L" },
  { value: "xl", id: "font-xl", text: "XL" },
];

const COLOR_CHOICES: Choice<HighlightColor>[] = [
  { value: "blue", id: "color-blue", text: "Blau" },
  { value: "orange", id: "color-orange", text: "Orange" },
  { value: "red", id: "color-red", text: "Rot" },
  { value: "pink", id: "color-pink", text: "Pink" },
  { value: "green", id: "color-green", text: "Grün" },
];

const APPEARANCE_CHOICES: Choice<Appearance>[] = [
  { value: "light", id: "appearance-light", text: "Hell" },
  { value: "dark", id: "appearance-dark", text: "Dunkel" },
];

export type ViewMenuDeps = {
  view: ViewModeBinding;
  parser: ParserModeBinding;
  highlight: HighlightModeBinding;
  paragraphNav: ParagraphNavBinding;
  settings: SettingsBinding;
  windows: boolean;
  refresh: () => void;
};

/**
 * Describes the View menu. Each pick goes through `settings` (which applies
 * and persists it) and then `refresh` re-syncs every check mark.
 */
export function viewMenuSpec(deps: ViewMenuDeps): SubmenuSpec {
  const { settings, refresh } = deps;
  const current = settings.get();
  const then = <T>(apply: (value: T) => void) => (value: T): void => {
    apply(value);
    refresh();
  };
  return {
    text: "Darstellung",
    entries: [
      ...radioEntries(VIEW_CHOICES, deps.view.getViewMode(), then(settings.setViewMode)),
      separator,
      ...radioEntries(PARSER_CHOICES, deps.parser.getParserMode(), then(settings.setParserMode)),
      separator,
      ...radioEntries(HIGHLIGHT_CHOICES, deps.highlight.getHighlightMode(), then(settings.setHighlightMode)),
      separator,
      {
        kind: "check",
        id: "view-paragraph-nav",
        text: "Absatzmarkierungen",
        checked: deps.paragraphNav.isEnabled(),
        run: () => {
          deps.paragraphNav.setEnabled(!deps.paragraphNav.isEnabled());
          refresh();
        },
      },
      separator,
      ...radioEntries(FONT_CHOICES, current.fontSize, then(settings.setFontSize)),
      separator,
      ...radioEntries(COLOR_CHOICES, current.highlightColor, then(settings.setHighlightColor)),
      separator,
      ...radioEntries(APPEARANCE_CHOICES, current.appearance, then(settings.setAppearance)),
      separator,
      {
        kind: "action",
        id: "view-fullscreen",
        text: "Vollbild",
        accelerator: deps.windows ? "F11" : "Ctrl+Cmd+F",
        run: () => void toggleNativeFullscreen(),
      },
    ],
  };
}
