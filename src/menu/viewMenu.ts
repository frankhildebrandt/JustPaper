import type { HighlightModeBinding } from "../highlightMode";
import type { ParagraphNavBinding } from "../paragraphNav";
import type { ParserModeBinding } from "../parserMode";
import type { SettingsBinding } from "../settings";
import {
  APPEARANCE_CHOICES,
  COLOR_CHOICES,
  FONT_CHOICES,
  HIGHLIGHT_CHOICES,
  PARSER_CHOICES,
  VIEW_CHOICES,
} from "../settingsChoices";
import type { ViewModeBinding } from "../viewMode";
import { toggleNativeFullscreen } from "../windowChrome";
import { radioEntries, separator, type SubmenuSpec } from "./spec";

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
 * Describes the View menu. Each pick goes through `settings`, which applies,
 * persists, and announces it; `refresh` re-syncs check marks for the
 * paragraph-nav toggle, which lives outside the settings.
 */
export function viewMenuSpec(deps: ViewMenuDeps): SubmenuSpec {
  const { settings } = deps;
  const current = settings.get();
  return {
    text: "Darstellung",
    entries: [
      ...radioEntries(VIEW_CHOICES, deps.view.getViewMode(), settings.setViewMode),
      separator,
      ...radioEntries(PARSER_CHOICES, deps.parser.getParserMode(), settings.setParserMode),
      separator,
      ...radioEntries(HIGHLIGHT_CHOICES, deps.highlight.getHighlightMode(), settings.setHighlightMode),
      separator,
      {
        kind: "check",
        id: "view-paragraph-nav",
        text: "Absatzmarkierungen",
        checked: deps.paragraphNav.isEnabled(),
        run: () => {
          deps.paragraphNav.setEnabled(!deps.paragraphNav.isEnabled());
          deps.refresh();
        },
      },
      separator,
      ...radioEntries(FONT_CHOICES, current.fontSize, settings.setFontSize),
      separator,
      ...radioEntries(COLOR_CHOICES, current.highlightColor, settings.setHighlightColor),
      separator,
      ...radioEntries(APPEARANCE_CHOICES, current.appearance, settings.setAppearance),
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
