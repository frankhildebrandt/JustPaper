import { expect, it } from "vitest";
import { isMac } from "../runtime";
import { isWindowsChrome } from "../windowChrome";
import { menuCommands } from "./commandItems";
import { menuSpecs } from "./menuSpecs";
import { DEFAULT_SETTINGS } from "../settings";
import { writingMenuSpec } from "./writingMenu";

function specsOn(platform: { windows: boolean; mac: boolean }) {
  const deps = {
    ...platform,
    editor: { isReading: () => false, isDrafting: () => false, kind: () => "markdown" },
    paperDoc: { recents: () => ["/a.md", "/b.md"] },
    project: {},
    assistant: {},
    settings: { get: () => DEFAULT_SETTINGS },
    appWindows: {},
  } as unknown as Parameters<typeof menuSpecs>[0];
  return menuSpecs(deps);
}

it("gives every entry its own id and shortcut", () => {
  const entries = specsOn({ windows: false, mac: true }).flatMap((submenu) => submenu.entries);
  const ids = entries.flatMap((entry) => ("id" in entry ? [entry.id] : []));
  const shortcuts = entries.flatMap((entry) =>
    "accelerator" in entry && entry.accelerator !== undefined ? [entry.accelerator] : [],
  );
  expect(new Set(ids).size).toBe(ids.length);
  expect(new Set(shortcuts).size).toBe(shortcuts.length);
});

it.each([
  ["Macintosh; Intel Mac OS X 10_15_7", "⌃⌘F", "⌘N"],
  ["X11; Linux x86_64", "F11", "Strg+N"],
  ["Windows NT 10.0; Win64; x64", "F11", "Strg+N"],
])("shows the shortcuts of the platform (%s)", (system, fullscreen, newDocument) => {
  const userAgent = `Mozilla/5.0 (${system}) AppleWebKit/605.1.15 (KHTML, like Gecko)`;
  const mac = isMac(userAgent);
  const commands = menuCommands(specsOn({ windows: isWindowsChrome(userAgent), mac }), mac);
  const shortcutOf = (id: string) => commands.find(({ item }) => item.id === id)?.item.shortcut;
  expect([shortcutOf("view-fullscreen"), shortcutOf("file-new")]).toEqual([fullscreen, newDocument]);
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
