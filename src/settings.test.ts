// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { bindSettings } from "./settings";
import type { SettingsSection } from "./settingsPage/fields";
import { renderSettings } from "./settingsPage/renderSettings";
import { markdownSection } from "./settingsPage/sections";
import { updatesSection } from "./settingsPage/updatesSection";
import type { UpdateStatus } from "./updates/updateStatus";

const effects = {
  fontSize: () => {},
  viewMode: () => {},
  parserMode: () => {},
  highlightMode: () => {},
  markdownFeatures: () => {},
  markdownGraphic: () => {},
  typstFeatures: () => {},
};

function page() {
  const root = document.createElement("div");
  document.body.append(root);
  const settings = bindSettings(root, effects);
  const check = vi.fn(async () => {});
  const installNow = vi.fn(async () => {});
  function render(section: SettingsSection) {
    renderSettings(root, [section], {
      activeId: section.id,
      navigate: () => {},
      close: () => {},
    });
  }
  function updates(status: UpdateStatus) {
    render(
      updatesSection({
        settings,
        version: "1.0",
        updates: { status: () => status, check, installNow },
      }),
    );
    return root.querySelector<HTMLButtonElement>(
      '[data-focus="update-action"]',
    )!;
  }
  function toggle(id: string) {
    return root.querySelector<HTMLInputElement>(`input[data-focus="${id}"]`)!;
  }
  return { settings, render, updates, toggle, check, installNow };
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  document.body.replaceChildren();
});

it("keeps valid preferences from earlier versions and rejects malformed flags", () => {
  localStorage.setItem(
    "justpaper.settings",
    JSON.stringify({
      parserMode: "typstView",
      fontSize: "huge",
      autoInstallUpdates: "false",
      markdownFeatures: { externalImage: "yes", table: false, removed: true },
      typstFeatures: { math: false },
    }),
  );
  const saved = bindSettings(document.body, effects).get();
  expect(saved).toMatchObject({
    parserMode: "typstView",
    fontSize: "l",
    autoInstallUpdates: false,
    markdownFeatures: { externalImage: false, table: false, heading: true },
    typstFeatures: { math: false, heading: true },
  });
  expect(saved.markdownFeatures).not.toHaveProperty("removed");
});

it("recovers from corrupt storage and restores changes made in the settings UI", () => {
  localStorage.setItem("justpaper.settings", "{");
  const { settings, render, toggle, updates } = page();
  render(markdownSection(settings));
  toggle("markdown-table").click();
  updates({ kind: "idle" });
  toggle("auto-check").click();
  toggle("auto-install").click();
  settings.setAppearance("dark");

  const markdownFeatures = vi.fn();
  const restored = bindSettings(document.body, {
    ...effects,
    markdownFeatures,
  });
  expect(document.body.dataset.theme).toBe("dark");
  expect(markdownFeatures).toHaveBeenCalledWith(
    expect.objectContaining({ table: false, wiki: true }),
  );
  expect(restored.get()).toMatchObject({
    autoCheckUpdates: false,
    autoInstallUpdates: true,
  });
});

it("runs the right update action and prevents duplicate installs or changes on managed systems", () => {
  const { updates, toggle, check, installNow } = page();
  updates({ kind: "idle" }).click();
  expect(check).toHaveBeenCalledWith("manual");
  updates({ kind: "checking" }).click();
  expect(check).toHaveBeenCalledOnce();
  updates({ kind: "available", version: "2.0" }).click();
  updates({ kind: "downloading", version: "2.0", progress: 0.3 }).click();
  expect(installNow).toHaveBeenCalledOnce();
  updates({ kind: "ready", version: "2.0" }).click();
  expect(installNow).toHaveBeenCalledTimes(2);
  expect(updates({ kind: "unsupported" }).disabled).toBe(true);
  expect(toggle("auto-check").disabled).toBe(true);
  expect(toggle("auto-install").disabled).toBe(true);
});

it("applies changes before notifying listeners even when storage is unavailable", () => {
  const unavailable = () => {
    throw new Error("storage unavailable");
  };
  vi.stubGlobal("localStorage", { getItem: unavailable, setItem: unavailable });
  const log: string[] = [];
  const settings = bindSettings(document.body, {
    ...effects,
    viewMode: (mode) => log.push(`apply ${mode}`),
  });
  log.length = 0;
  const stop = settings.onChange((next) => log.push(`notify ${next.viewMode}`));
  settings.setViewMode("normal");
  stop();
  settings.setViewMode("typewriter");
  expect(log).toEqual(["apply normal", "notify normal", "apply typewriter"]);
});
