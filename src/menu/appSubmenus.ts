import type { PaperEditor } from "../markdown/editor";
import { separator, type MenuEntry, type SubmenuSpec } from "./spec";

const QUIT_ACCELERATOR = "CmdOrCtrl+Q";
const SETTINGS_ACCELERATOR = "CmdOrCtrl+,";

type AppMenuCommands = {
  openSettings: () => void;
  openCommands: () => void;
  quit: () => void;
};

/**
 * Describes the app menu: About, Settings, commands, and Quit. Quit closes
 * every window through its unsaved-changes prompt instead of the predefined
 * Quit item, which would terminate at once.
 */
export function appSubmenuSpec(windows: boolean, commands: AppMenuCommands): SubmenuSpec {
  const hideEntries: MenuEntry[] = windows
    ? []
    : [
        { kind: "native", item: "Hide", text: "JustPaper ausblenden" },
        { kind: "native", item: "HideOthers", text: "Andere ausblenden" },
        separator,
      ];
  return {
    text: "JustPaper",
    entries: [
      { kind: "native", item: { About: { name: "JustPaper" } }, text: "Über JustPaper" },
      separator,
      { kind: "action", id: "app-settings", text: "Einstellungen …", accelerator: SETTINGS_ACCELERATOR, run: commands.openSettings },
      { kind: "action", id: "app-commands", text: "Befehle …", accelerator: "Shift+CmdOrCtrl+P", run: commands.openCommands },
      separator,
      ...hideEntries,
      { kind: "action", id: "app-quit", text: "JustPaper beenden", accelerator: QUIT_ACCELERATOR, run: commands.quit },
    ],
  };
}

/**
 * Describes the Edit menu: native clipboard and undo items plus find and replace.
 */
export function editMenuSpec(editor: Pick<PaperEditor, "openSearch" | "openGotoLine">): SubmenuSpec {
  return {
    text: "Bearbeiten",
    entries: [
      { kind: "native", item: "Undo", text: "Widerrufen" },
      { kind: "native", item: "Redo", text: "Wiederholen" },
      separator,
      { kind: "native", item: "Cut", text: "Ausschneiden" },
      { kind: "native", item: "Copy", text: "Kopieren" },
      { kind: "native", item: "Paste", text: "Einsetzen" },
      { kind: "native", item: "SelectAll", text: "Alles auswählen" },
      separator,
      { kind: "action", id: "edit-find", text: "Suchen und Ersetzen …", accelerator: "CmdOrCtrl+F", run: editor.openSearch },
      { kind: "action", id: "edit-goto-line", text: "Gehe zu Zeile …", accelerator: "CmdOrCtrl+L", run: editor.openGotoLine },
    ],
  };
}
