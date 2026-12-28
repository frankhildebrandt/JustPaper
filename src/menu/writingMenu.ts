import type { PaperEditor } from "../markdown/editor";
import type { SettingsBinding } from "../settings";
import { HIGHLIGHT_CHOICES, WRITING_SWITCHES } from "../settingsChoices";
import { radioEntries, separator, type SubmenuSpec } from "./spec";
import { switchEntries } from "./switchEntries";

export type WordHelpCommands = { openRhymes: () => void; openSynonyms: () => void };

const FOCUS_CHOICES = HIGHLIGHT_CHOICES.map((choice) => ({ ...choice, text: `Fokus: ${choice.text}` }));

/**
 * Describes the Writing menu: the typewriter, rhymes and synonyms, what stays
 * in focus, and the help shown in the text. Drafting belongs to the open window, so a new
 * start never surprises with a dead delete key.
 */
export function writingMenuSpec(
  settings: SettingsBinding,
  editor: Pick<PaperEditor, "isDrafting" | "kind" | "setDrafting">,
  { openRhymes, openSynonyms }: WordHelpCommands,
): SubmenuSpec {
  const { viewMode, highlightMode } = settings.get();
  const isProse = editor.kind() !== "code";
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
      {
        kind: "check",
        id: "writing-draft",
        text: "Entwurf ohne Löschen",
        checked: editor.isDrafting(),
        run: () => editor.setDrafting(!editor.isDrafting()),
      },
      {
        kind: "action",
        id: "writing-rhymes",
        text: "Reime finden …",
        accelerator: "Shift+CmdOrCtrl+D",
        enabled: isProse,
        run: isProse ? openRhymes : undefined,
      },
      {
        kind: "action",
        id: "writing-synonyms",
        text: "Synonyme finden …",
        accelerator: "Shift+CmdOrCtrl+Y",
        enabled: isProse,
        run: isProse ? openSynonyms : undefined,
      },
      separator,
      ...radioEntries(FOCUS_CHOICES, highlightMode, (next) => settings.update({ highlightMode: next })),
      separator,
      ...switchEntries(settings, WRITING_SWITCHES),
    ],
  };
}
