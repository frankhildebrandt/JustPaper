import type { DocumentBinding } from "../document";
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
 * Describes the File menu: documents, folders, and recents.
 */
export function fileMenuSpec(paperDoc: DocumentBinding, newWindow: () => void): SubmenuSpec {
  const entries: MenuEntry[] = [
    { kind: "action", id: "file-new", text: "Neu", accelerator: "CmdOrCtrl+N", run: () => void paperDoc.newDocument() },
    { kind: "action", id: "file-new-window", text: "Neues Fenster", accelerator: "Shift+CmdOrCtrl+N", run: newWindow },
    separator,
    { kind: "action", id: "file-open", text: "Öffnen …", accelerator: "CmdOrCtrl+O", run: () => void paperDoc.open() },
    { kind: "action", id: "file-open-folder", text: "Ordner öffnen …", accelerator: "Shift+CmdOrCtrl+O", run: () => void paperDoc.openFolder() },
    { kind: "action", id: "file-open-typst", text: "Typst-Projekt öffnen …", run: () => void paperDoc.openTypstDocument() },
    separator,
    { kind: "action", id: "file-save", text: "Speichern", accelerator: "CmdOrCtrl+S", run: () => void paperDoc.save() },
    { kind: "action", id: "file-save-as", text: "Speichern unter …", accelerator: "Shift+CmdOrCtrl+S", run: () => void paperDoc.saveAs() },
    { kind: "action", id: "file-close", text: "Fenster schließen", accelerator: "CmdOrCtrl+W", run: requestWindowClose },
    separator,
    ...recentEntries(paperDoc),
  ];
  return { text: "Datei", entries };
}
