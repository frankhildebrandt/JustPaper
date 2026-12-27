import type { SettingsBinding } from "../settings";
import { HIGHLIGHT_CHOICES, WRITING_SWITCHES } from "../settingsChoices";
import { radioEntries, separator, type SubmenuSpec } from "./spec";
import { switchEntries } from "./switchEntries";

const FOCUS_CHOICES = HIGHLIGHT_CHOICES.map((choice) => ({ ...choice, text: `Fokus: ${choice.text}` }));

/**
 * Describes the Writing menu: the typewriter, what stays in focus, and the
 * help shown in the text.
 */
export function writingMenuSpec(settings: SettingsBinding): SubmenuSpec {
  const { viewMode, highlightMode } = settings.get();
  return {
    text: "Schreiben",
    entries: [
      {
        kind: "check",
        id: "writing-typewriter",
        text: "Schreibmaschine",
        accelerator: "Shift+CmdOrCtrl+T",
        checked: viewMode === "typewriter",
        run: () =>
          settings.update({ viewMode: settings.get().viewMode === "typewriter" ? "normal" : "typewriter" }),
      },
      separator,
      ...radioEntries(FOCUS_CHOICES, highlightMode, (next) => settings.update({ highlightMode: next })),
      separator,
      ...switchEntries(settings, WRITING_SWITCHES),
    ],
  };
}
