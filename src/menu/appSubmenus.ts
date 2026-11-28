import type { ProjectCommands } from "../projectCommands";
import { requestWindowClose } from "../windowChrome";
import { separator, type MenuEntry, type SubmenuSpec } from "./spec";

const QUIT_ACCELERATOR = "CmdOrCtrl+Q";
const SETTINGS_ACCELERATOR = "CmdOrCtrl+,";

/**
 * Describes the app menu: About, Settings, and Quit. Quit closes the window
 * through the unsaved-changes prompt instead of the predefined Quit item,
 * which would terminate at once.
 */
export function appSubmenuSpec(windows: boolean, openSettings: () => void): SubmenuSpec {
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
      { kind: "action", id: "app-settings", text: "Einstellungen …", accelerator: SETTINGS_ACCELERATOR, run: openSettings },
      separator,
      ...hideEntries,
      { kind: "action", id: "app-quit", text: "JustPaper beenden", accelerator: QUIT_ACCELERATOR, run: requestWindowClose },
    ],
  };
}

/**
 * Describes the Edit menu: native clipboard and undo items plus in-document find.
 */
export function editMenuSpec(project: ProjectCommands): SubmenuSpec {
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
      { kind: "action", id: "edit-find-in-document", text: "Im Dokument suchen", accelerator: "CmdOrCtrl+F", run: project.findInDocument },
    ],
  };
}
