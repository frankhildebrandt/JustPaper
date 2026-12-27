import { expect, it } from "vitest";
import { menuSpecs } from "./menuSpecs";
import { DEFAULT_SETTINGS } from "../settings";
import { writingMenuSpec } from "./writingMenu";

it("gives every entry its own id and shortcut", () => {
  const deps = {
    windows: false,
    editor: { isReading: () => false, isDrafting: () => false, kind: () => "markdown" },
    paperDoc: { recents: () => ["/a.md", "/b.md"] },
    project: {},
    assistant: {},
    settings: { get: () => DEFAULT_SETTINGS },
    appWindows: {},
  } as unknown as Parameters<typeof menuSpecs>[0];
  const entries = menuSpecs(deps).flatMap((submenu) => submenu.entries);
  const ids = entries.flatMap((entry) => ("id" in entry ? [entry.id] : []));
  const shortcuts = entries.flatMap((entry) =>
    "accelerator" in entry && entry.accelerator !== undefined ? [entry.accelerator] : [],
  );
  expect(new Set(ids).size).toBe(ids.length);
  expect(new Set(shortcuts).size).toBe(shortcuts.length);
});

it.each(["writing-rhymes", "writing-synonyms"])("offers %s everywhere but in source files", (id) => {
  const command = (kind: string) =>
    writingMenuSpec(
      { get: () => DEFAULT_SETTINGS } as Parameters<typeof writingMenuSpec>[0],
      { isDrafting: () => false, kind: () => kind } as Parameters<typeof writingMenuSpec>[1],
      { openRhymes: () => {}, openSynonyms: () => {} },
    ).entries.find((entry) => "id" in entry && entry.id === id);
  expect(command("markdown")).toMatchObject({ enabled: true, run: expect.any(Function) });
  expect(command("code")).toMatchObject({ enabled: false, run: undefined });
});
