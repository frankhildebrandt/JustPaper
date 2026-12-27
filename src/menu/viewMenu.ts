import type { PaperEditor } from "../markdown/editor";
import { DEFAULT_SETTINGS, type SettingsBinding } from "../settings";
import {
  APPEARANCE_CHOICES,
  COLOR_CHOICES,
  FONT_CHOICES,
  HIGHLIGHT_CHOICES,
  VIEW_CHOICES,
} from "../settingsChoices";
import { toggleNativeFullscreen } from "../windowChrome";
import { radioEntries, separator, type SubmenuSpec } from "./spec";

type ViewMenuDeps = {
  settings: SettingsBinding;
  editor: Pick<PaperEditor, "isReading" | "setReading">;
  windows: boolean;
};

/** Picks the neighbouring font size and stops at both ends. */
function stepFontSize(settings: SettingsBinding, step: 1 | -1): void {
  const index = FONT_CHOICES.findIndex(({ value }) => value === settings.get().fontSize);
  const next = FONT_CHOICES[index + step];
  if (next !== undefined) {
    settings.update({ fontSize: next.value });
  }
}

/**
 * Describes the View menu. Reading mode belongs to the open window; every
 * other pick goes through `settings`, which applies, persists, and announces it.
 */
export function viewMenuSpec({ settings, editor, windows }: ViewMenuDeps): SubmenuSpec {
  const current = settings.get();
  return {
    text: "Darstellung",
    entries: [
      {
        kind: "check",
        id: "view-reading",
        text: "Lesemodus",
        accelerator: "Shift+CmdOrCtrl+R",
        checked: editor.isReading(),
        run: () => editor.setReading(!editor.isReading()),
      },
      {
        kind: "check",
        id: "view-formatted",
        text: "Formatierte Ansicht",
        accelerator: "Shift+CmdOrCtrl+M",
        checked: current.formatted,
        run: () => settings.update({ formatted: !settings.get().formatted }),
      },
      separator,
      ...radioEntries(VIEW_CHOICES, current.viewMode, (viewMode) => settings.update({ viewMode })),
      separator,
      ...radioEntries(HIGHLIGHT_CHOICES, current.highlightMode, (highlightMode) =>
        settings.update({ highlightMode }),
      ),
      separator,
      {
        kind: "check",
        id: "view-paragraph-nav",
        text: "Absatzmarkierungen",
        checked: current.paragraphNav,
        run: () => settings.update({ paragraphNav: !settings.get().paragraphNav }),
      },
      {
        kind: "check",
        id: "view-status-bar",
        text: "Statuszeile",
        checked: current.statusBar,
        run: () => settings.update({ statusBar: !settings.get().statusBar }),
      },
      separator,
      { kind: "action", id: "font-bigger", text: "Schrift vergrößern", accelerator: "CmdOrCtrl+NumpadAdd", run: () => stepFontSize(settings, 1) },
      { kind: "action", id: "font-smaller", text: "Schrift verkleinern", accelerator: "CmdOrCtrl+-", run: () => stepFontSize(settings, -1) },
      { kind: "action", id: "font-reset", text: "Standardgröße", accelerator: "CmdOrCtrl+0", run: () => settings.update({ fontSize: DEFAULT_SETTINGS.fontSize }) },
      separator,
      ...radioEntries(COLOR_CHOICES, current.highlightColor, (highlightColor) =>
        settings.update({ highlightColor }),
      ),
      separator,
      ...radioEntries(APPEARANCE_CHOICES, current.appearance, (appearance) =>
        settings.update({ appearance }),
      ),
      separator,
      {
        kind: "action",
        id: "view-fullscreen",
        text: "Vollbild",
        accelerator: windows ? "F11" : "Ctrl+Cmd+F",
        run: () => void toggleNativeFullscreen(),
      },
    ],
  };
}
