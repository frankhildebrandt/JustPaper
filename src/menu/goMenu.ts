import type { DocumentBinding } from "../document";
import type { ProjectCommands } from "../projectCommands";
import { separator, type SubmenuSpec } from "./spec";

type GoCommands = {
  openOutline: () => void;
  openGotoLine: () => void;
};

/**
 * Describes the Go menu: every jump within the document and the project.
 */
export function goMenuSpec(
  paperDoc: Pick<DocumentBinding, "goBack" | "goForward">,
  project: ProjectCommands,
  commands: GoCommands,
): SubmenuSpec {
  return {
    text: "Gehe zu",
    entries: [
      { kind: "action", id: "go-outline", text: "Kapitel …", accelerator: "CmdOrCtrl+K", run: commands.openOutline },
      { kind: "action", id: "go-line", text: "Zeile …", accelerator: "CmdOrCtrl+L", run: commands.openGotoLine },
      separator,
      { kind: "action", id: "go-file", text: "Datei im Projekt …", accelerator: "CmdOrCtrl+P", run: project.quickOpen },
      { kind: "action", id: "go-search", text: "Im Projekt suchen …", accelerator: "Shift+CmdOrCtrl+F", run: project.findInProject },
      { kind: "action", id: "go-recent", text: "Zuletzt geöffnet …", accelerator: "CmdOrCtrl+E", run: project.lastOpened },
      separator,
      { kind: "action", id: "go-outgoing", text: "Ausgehende Links …", accelerator: "CmdOrCtrl+J", run: project.jumpOutgoing },
      { kind: "action", id: "go-incoming", text: "Eingehende Links …", accelerator: "Shift+CmdOrCtrl+J", run: project.jumpIncoming },
      separator,
      { kind: "action", id: "go-back", text: "Zurück", accelerator: "CmdOrCtrl+Alt+Left", run: () => void paperDoc.goBack() },
      { kind: "action", id: "go-forward", text: "Vorwärts", accelerator: "CmdOrCtrl+Alt+Right", run: () => void paperDoc.goForward() },
    ],
  };
}
