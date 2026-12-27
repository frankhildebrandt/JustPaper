import { expect, it, vi } from "vitest";
import { menuCommands } from "./commandItems";
import { shortcutLabel } from "./shortcutLabel";
import { separator } from "./spec";

it("lists runnable entries with shortcut or check mark and skips the rest", () => {
  const run = vi.fn();
  const commands = menuCommands(
    [
      {
        text: "Datei",
        entries: [
          { kind: "action", id: "new", text: "Neu", accelerator: "CmdOrCtrl+N", run },
          { kind: "action", id: "none", text: "Leer", enabled: false },
          separator,
          { kind: "native", item: "Copy" },
          { kind: "check", id: "on", text: "Aktiv", checked: true, run },
        ],
      },
    ],
    false,
  );
  expect(commands.map(({ item }) => item)).toEqual([
    { id: "new", title: "Datei: Neu", shortcut: "⌘N" },
    { id: "on", title: "Datei: Aktiv", shortcut: "✓" },
  ]);
  commands[0].run();
  expect(run).toHaveBeenCalledOnce();
});

it("orders modifiers the way each platform shows them", () => {
  expect(shortcutLabel("CmdOrCtrl+Alt+Left", false)).toBe("⌥⌘←");
  expect(shortcutLabel("Shift+CmdOrCtrl+P", false)).toBe("⇧⌘P");
  expect(shortcutLabel("Shift+CmdOrCtrl+P", true)).toBe("Strg+Umschalt+P");
  expect(shortcutLabel("CmdOrCtrl+-", false)).toBe("⌘-");
});
