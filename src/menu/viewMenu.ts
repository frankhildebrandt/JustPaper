import type { PaperEditor } from "../markdown/editor";
import { DEFAULT_SETTINGS, type SettingsBinding } from "../settings";
import { FONT_CHOICES, VIEW_SWITCHES } from "../settingsChoices";
import { toggleNativeFullscreen } from "../windowChrome";
import { separator, type SubmenuSpec } from "./spec";
import { switchEntries } from "./switchEntries";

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
 * Describes the View menu. Reading mode belongs to the open window; colors
 * and other rarely changed looks live on the settings page only.
 */
export function viewMenuSpec({ settings, editor, windows }: ViewMenuDeps): SubmenuSpec {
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
      ...switchEntries(settings, VIEW_SWITCHES),
      separator,
      { kind: "action", id: "font-bigger", text: "Schrift vergrößern", accelerator: "CmdOrCtrl+NumpadAdd", run: () => stepFontSize(settings, 1) },
      { kind: "action", id: "font-smaller", text: "Schrift verkleinern", accelerator: "CmdOrCtrl+-", run: () => stepFontSize(settings, -1) },
      { kind: "action", id: "font-reset", text: "Standardgröße", accelerator: "CmdOrCtrl+0", run: () => settings.update({ fontSize: DEFAULT_SETTINGS.fontSize }) },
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
