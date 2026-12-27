import type { DocumentBinding } from "../document";
import type { PaperEditor } from "../markdown/editor";
import type { ProjectCommands } from "../projectCommands";
import type { SettingsBinding } from "../settings";
import type { AppWindows } from "../windows/appWindows";
import { appSubmenuSpec, editMenuSpec } from "./appSubmenus";
import { markdownMenuSpec, typstMenuSpec } from "./featureMenus";
import { fileMenuSpec } from "./fileMenu";
import type { SubmenuSpec } from "./spec";
import { viewMenuSpec } from "./viewMenu";

type MenuSpecDeps = {
  windows: boolean;
  editor: PaperEditor;
  paperDoc: DocumentBinding;
  project: ProjectCommands;
  settings: SettingsBinding;
  appWindows: Pick<AppWindows, "open" | "quit">;
  openSettings: () => void;
  openCommands: () => void;
};

/**
 * Describes every menu for the current state. The native menu bar and the
 * command palette are both built from it, so they never drift apart.
 */
export function menuSpecs(deps: MenuSpecDeps): SubmenuSpec[] {
  const { windows, editor, paperDoc, project, settings, appWindows } = deps;
  return [
    appSubmenuSpec(windows, { ...deps, quit: appWindows.quit }),
    fileMenuSpec(paperDoc, project, () => appWindows.open()),
    editMenuSpec(editor),
    markdownMenuSpec(settings),
    typstMenuSpec(settings),
    viewMenuSpec({ settings, editor, windows }),
  ];
}
