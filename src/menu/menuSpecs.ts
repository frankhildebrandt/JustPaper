import type { DocumentBinding } from "../document";
import type { PaperEditor } from "../markdown/editor";
import type { ProjectCommands } from "../projectCommands";
import type { SettingsBinding } from "../settings";
import type { AppWindows } from "../windows/appWindows";
import { appSubmenuSpec, editMenuSpec } from "./appSubmenus";
import { fileMenuSpec } from "./fileMenu";
import { goMenuSpec } from "./goMenu";
import type { SubmenuSpec } from "./spec";
import { viewMenuSpec } from "./viewMenu";
import { writingMenuSpec } from "./writingMenu";

type MenuSpecDeps = {
  windows: boolean;
  editor: PaperEditor;
  paperDoc: DocumentBinding;
  project: ProjectCommands;
  settings: SettingsBinding;
  appWindows: Pick<AppWindows, "open" | "quit">;
  openSettings: () => void;
  openCommands: () => void;
  openOutline: () => void;
};

/**
 * Describes every menu for the current state. The native menu bar and the
 * command palette are both built from it, so they never drift apart.
 */
export function menuSpecs(deps: MenuSpecDeps): SubmenuSpec[] {
  const { windows, editor, paperDoc, project, settings, appWindows } = deps;
  return [
    appSubmenuSpec(windows, { ...deps, quit: appWindows.quit }),
    fileMenuSpec(paperDoc, () => appWindows.open()),
    editMenuSpec(editor),
    writingMenuSpec(settings),
    viewMenuSpec({ settings, editor, windows }),
    goMenuSpec(paperDoc, project, { openOutline: deps.openOutline, openGotoLine: editor.openGotoLine }),
  ];
}
