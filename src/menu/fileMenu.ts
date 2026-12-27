import type { DocumentBinding } from "../document";
import type { ProjectCommands } from "../projectCommands";
import { requestWindowClose } from "../windowChrome";
import { recentFileLabels } from "../recentFiles";
import { separator, type ActionEntry, type MenuEntry, type SubmenuSpec } from "./spec";

/**
 * Returns one numbered entry per recent file, or a disabled placeholder.
 */
function recentEntries(paperDoc: DocumentBinding): ActionEntry[] {
  const recents = paperDoc.recents();
  if (recents.length === 0) {
    return [{ kind: "action", id: "file-recent-empty", text: "Keine zuletzt geöffneten Dateien", enabled: false }];
  }
  const labels = recentFileLabels(recents);
  return recents.map((path, index) => ({
    kind: "action",
    id: `file-recent:${path}`,
    text: labels[index] ?? path,
    accelerator: `CmdOrCtrl+${index + 1}`,
    run: () => void paperDoc.openRecent(path),
  }));
}

/**
 * Describes the File menu: documents, project navigation, and recents.
 */
export function fileMenuSpec(paperDoc: DocumentBinding, project: ProjectCommands, newWindow: () => void): SubmenuSpec {
  const entries: MenuEntry[] = [
    { kind: "action", id: "file-new", text: "Neu", accelerator: "CmdOrCtrl+N", run: () => void paperDoc.newDocument() },
    { kind: "action", id: "file-new-window", text: "Neues Fenster", accelerator: "Shift+CmdOrCtrl+N", run: newWindow },
    { kind: "action", id: "file-open", text: "Öffnen …", accelerator: "CmdOrCtrl+O", run: () => void paperDoc.open() },
    { kind: "action", id: "file-open-folder", text: "Ordner öffnen …", accelerator: "Shift+CmdOrCtrl+O", run: () => void paperDoc.openFolder() },
    { kind: "action", id: "file-open-typst", text: "Typst-Dokument öffnen …", run: () => void paperDoc.openTypstDocument() },
    { kind: "action", id: "file-save", text: "Speichern", accelerator: "CmdOrCtrl+S", run: () => void paperDoc.save() },
    { kind: "action", id: "file-save-as", text: "Speichern unter …", accelerator: "Shift+CmdOrCtrl+S", run: () => void paperDoc.saveAs() },
    { kind: "action", id: "file-close", text: "Fenster schließen", accelerator: "CmdOrCtrl+W", run: requestWindowClose },
    separator,
    { kind: "action", id: "file-quick-open", text: "Datei suchen", accelerator: "CmdOrCtrl+P", run: project.quickOpen },
    { kind: "action", id: "file-find-in-project", text: "Im Projekt suchen", accelerator: "Shift+CmdOrCtrl+F", run: project.findInProject },
    { kind: "action", id: "file-jump-outgoing", text: "Ausgehende Links", accelerator: "CmdOrCtrl+J", run: project.jumpOutgoing },
    { kind: "action", id: "file-jump-incoming", text: "Eingehende Links", accelerator: "Shift+CmdOrCtrl+J", run: project.jumpIncoming },
    { kind: "action", id: "file-last-opened", text: "Zuletzt geöffnet", accelerator: "CmdOrCtrl+E", run: project.lastOpened },
    { kind: "action", id: "file-go-back", text: "Zurück", accelerator: "CmdOrCtrl+Alt+Left", run: () => void paperDoc.goBack() },
    { kind: "action", id: "file-go-forward", text: "Vorwärts", accelerator: "CmdOrCtrl+Alt+Right", run: () => void paperDoc.goForward() },
    separator,
    ...recentEntries(paperDoc),
  ];
  return { text: "Datei", entries };
}
