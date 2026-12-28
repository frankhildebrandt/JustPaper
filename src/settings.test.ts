// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { bindSettings } from "./settings";
import { bindTheme } from "./theme";
import type { SettingsSection } from "./settingsPage/fields";
import { renderSettings } from "./settingsPage/renderSettings";
import { appearanceSection, writingSection } from "./settingsPage/sections";
import { updatesSection } from "./settingsPage/updatesSection";
import type { UpdateStatus } from "./updates/updateStatus";

function page() {
  const root = document.createElement("div");
  document.body.append(root);
  const settings = bindSettings(() => {}, {});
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
      formatted: false,
      parserMode: "typstView",
      fontSize: "huge",
      autoInstallUpdates: "false",
      externalImages: "yes",
      assistantModel: 5,
      assistantEffort: "ultra",
      rhymeScheme: "AB 12",
      innerRhymes: "ja",
      rhymeSyllables: 7,
      rhymePurity: "any",
      markdownFeatures: { table: false },
    }),
  );
  const saved = bindSettings(() => {}, {}).get();
  expect(saved).toMatchObject({
    formatted: false,
    fontSize: "m",
    autoInstallUpdates: false,
    externalImages: false,
    assistantModel: "",
    assistantEffort: "",
    rhymeScheme: "",
    innerRhymes: false,
    rhymeSyllables: 2,
    rhymePurity: "rough",
  });
  expect(saved).not.toHaveProperty("parserMode");
  expect(saved).not.toHaveProperty("markdownFeatures");
});

it("recovers from corrupt storage and restores changes made in the settings UI", () => {
  localStorage.setItem("justpaper.settings", "{");
  const { settings, render, toggle, updates } = page();
  render(writingSection(settings));
  toggle("fillerWords").click();
  expect(toggle("crudeWords").checked).toBe(false);
  toggle("crudeWords").click();
  render(appearanceSection(settings));
  toggle("statusBar").click();
  updates({ kind: "idle" });
  toggle("auto-check").click();
  toggle("auto-install").click();
  settings.update({ appearance: "dark" });

  const fillerWords = vi.fn();
  const restored = bindSettings(bindTheme(document.body), {
    fillerWords,
  });
  expect(document.body.dataset.theme).toBe("dark");
  expect(fillerWords).toHaveBeenCalledWith(true);
  expect(restored.get()).toMatchObject({
    statusBar: false,
    crudeWords: true,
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
  const settings = bindSettings(() => {}, {
    viewMode: (mode) => log.push(`apply ${mode}`),
  });
  log.length = 0;
  const stop = settings.onChange((next) => log.push(`notify ${next.viewMode}`));
  settings.update({ viewMode: "normal" });
  stop();
  settings.update({ viewMode: "typewriter" });
  expect(log).toEqual(["apply normal", "notify normal", "apply typewriter"]);
});

it("adopts another window's settings and only applies what changed", () => {
  const log: string[] = [];
  const settings = bindSettings(() => {}, {
    viewMode: (mode) => log.push(mode),
    formatted: (formatted) => log.push(String(formatted)),
  });
  log.length = 0;
  bindSettings(() => {}, {}).update({ viewMode: "normal" });
  settings.reload();
  settings.reload();
  expect(log).toEqual(["normal"]);
  expect(settings.get().viewMode).toBe("normal");
});
