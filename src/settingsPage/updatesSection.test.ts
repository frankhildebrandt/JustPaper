import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../settings";
import type { UpdateStatus } from "../updates/updateStatus";
import type { ActionField, SettingsField, ToggleField } from "./fields";
import { updatesSection, type UpdatesSectionDeps } from "./updatesSection";

function deps(status: UpdateStatus, overrides: Partial<UpdatesSectionDeps> = {}) {
  const log: string[] = [];
  const value: UpdatesSectionDeps = {
    settings: {
      get: () => DEFAULT_SETTINGS,
      setAutoCheckUpdates: (enabled) => log.push(`auto-check ${enabled}`),
      setAutoInstallUpdates: (enabled) => log.push(`auto-install ${enabled}`),
    },
    updates: {
      status: () => status,
      check: async (trigger) => {
        log.push(`check ${trigger}`);
      },
      installNow: async () => {
        log.push("install now");
      },
    },
    version: "0.3.2",
    ...overrides,
  };
  return { value, log };
}

function fields(status: UpdateStatus): SettingsField[] {
  return updatesSection(deps(status).value).groups.flatMap((group) => group.fields);
}

function field<T extends SettingsField>(all: SettingsField[], id: string): T {
  const found = all.find((candidate) => candidate.id === id);
  if (found === undefined) {
    throw new Error(`missing field ${id}`);
  }
  return found as T;
}

describe("updatesSection", () => {
  it("shows the installed version", () => {
    expect(field(fields({ kind: "idle" }), "version")).toMatchObject({ text: "0.3.2" });
  });

  it("offers a manual check that never opens a dialog", () => {
    const d = deps({ kind: "idle" });
    const action = field<ActionField>(
      updatesSection(d.value).groups.flatMap((group) => group.fields),
      "update-action",
    );
    expect(action.buttonText).toBe("Jetzt suchen");
    action.run();
    expect(d.log).toEqual(["check manual"]);
  });

  it("offers installation once an update is available", () => {
    const d = deps({ kind: "available", version: "0.4.0" });
    const action = field<ActionField>(
      updatesSection(d.value).groups.flatMap((group) => group.fields),
      "update-action",
    );
    expect(action.buttonText).toBe("Installieren und neu starten");
    action.run();
    expect(d.log).toEqual(["install now"]);
  });

  it("offers an immediate restart for a downloaded update", () => {
    expect(field<ActionField>(fields({ kind: "ready", version: "0.4.0" }), "update-action").buttonText).toBe(
      "Jetzt neu starten",
    );
  });

  it("disables the action while the updater works", () => {
    expect(field<ActionField>(fields({ kind: "checking" }), "update-action").disabled).toBe(true);
    expect(
      field<ActionField>(fields({ kind: "downloading", version: "0.4.0", progress: 0.3 }), "update-action").disabled,
    ).toBe(true);
  });

  it("describes the status as the action's label", () => {
    expect(field<ActionField>(fields({ kind: "available", version: "0.4.0" }), "update-action").label).toBe(
      "Version 0.4.0 ist verfügbar.",
    );
  });

  it("disables every control on installs that cannot update themselves", () => {
    const all = fields({ kind: "unsupported" });
    expect(field<ToggleField>(all, "auto-check").disabled).toBe(true);
    expect(field<ToggleField>(all, "auto-install").disabled).toBe(true);
    expect(field<ActionField>(all, "update-action").disabled).toBe(true);
  });

  it("writes both update preferences through the settings", () => {
    const d = deps({ kind: "idle" });
    const all = updatesSection(d.value).groups.flatMap((group) => group.fields);
    field<ToggleField>(all, "auto-check").set(false);
    field<ToggleField>(all, "auto-install").set(true);
    expect(d.log).toEqual(["auto-check false", "auto-install true"]);
  });
});
