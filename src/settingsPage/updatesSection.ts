import type { SettingsBinding } from "../settings";
import type { UpdateController } from "../updates/updateController";
import { describeUpdateStatus, isBusy, type UpdateStatus } from "../updates/updateStatus";
import type { ActionField, SettingsSection } from "./fields";

export const UPDATES_SECTION = "updates";

type UpdatesSectionDeps = {
  settings: Pick<SettingsBinding, "get" | "update">;
  updates: Pick<UpdateController, "status" | "check" | "installNow">;
  version: string;
};

/**
 * Describes the Updates section: the two automation switches, the running
 * version, and one status line whose button fits the updater's state.
 */
export function updatesSection(deps: UpdatesSectionDeps): SettingsSection {
  const current = deps.settings.get();
  const status = deps.updates.status();
  const unsupported = status.kind === "unsupported";
  return {
    id: UPDATES_SECTION,
    title: "Updates",
    groups: [
      {
        title: "Automatisch",
        fields: [
          {
            kind: "toggle",
            id: "auto-check",
            label: "Automatisch nach Updates suchen",
            hint: "Beim Start und danach alle 6 Stunden.",
            checked: current.autoCheckUpdates,
            disabled: unsupported,
            set: (autoCheckUpdates) => deps.settings.update({ autoCheckUpdates }),
          },
          {
            kind: "toggle",
            id: "auto-install",
            label: "Updates automatisch laden und installieren",
            hint: "Lädt im Hintergrund und installiert beim Beenden, ohne zu fragen.",
            checked: current.autoInstallUpdates,
            disabled: unsupported,
            set: (autoInstallUpdates) => deps.settings.update({ autoInstallUpdates }),
          },
        ],
      },
      {
        title: "Version",
        fields: [
          { kind: "info", id: "version", label: "Laufende Version", text: deps.version },
          statusAction(status, current.autoInstallUpdates, deps.updates),
        ],
      },
    ],
  };
}

/**
 * Returns the status line with the button that moves the updater forward.
 */
function statusAction(
  status: UpdateStatus,
  autoInstall: boolean,
  updates: UpdatesSectionDeps["updates"],
): ActionField {
  const base = { kind: "action", id: "update-action", label: describeUpdateStatus(status, autoInstall) } as const;
  switch (status.kind) {
    case "available":
    case "ready":
      return { ...base, buttonText: "Installieren und neu starten", run: () => void updates.installNow() };
    case "installed":
      return { ...base, buttonText: "Jetzt neu starten", run: () => void updates.installNow() };
    default:
      return {
        ...base,
        buttonText: "Jetzt suchen",
        disabled: isBusy(status) || status.kind === "unsupported",
        run: () => void updates.check("manual"),
      };
  }
}
