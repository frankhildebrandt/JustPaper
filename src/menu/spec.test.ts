import { describe, expect, it } from "vitest";
import { checkStates, radioEntries, separator, shortcutsOf, type SubmenuSpec } from "./spec";

const noop = (): void => undefined;

describe("radioEntries", () => {
  it("checks exactly the current choice and selects by value", () => {
    const picked: string[] = [];
    const entries = radioEntries(
      [
        { value: "a", id: "x-a", text: "A" },
        { value: "b", id: "x-b", text: "B" },
      ],
      "b",
      (value) => picked.push(value),
    );
    expect(entries.map((entry) => entry.checked)).toEqual([false, true]);
    entries[0].run();
    expect(picked).toEqual(["a"]);
  });
});

describe("shortcutsOf and checkStates", () => {
  const menus: SubmenuSpec[] = [
    {
      text: "File",
      entries: [
        { kind: "action", id: "new", text: "New", accelerator: "CmdOrCtrl+N", run: noop },
        { kind: "action", id: "typst", text: "Typst", run: noop },
        { kind: "action", id: "empty", text: "None", accelerator: "CmdOrCtrl+1", enabled: false },
        separator,
        { kind: "check", id: "dark", text: "Dark", checked: true, run: noop },
      ],
    },
  ];

  it("collects only runnable actions with accelerators", () => {
    expect(shortcutsOf(menus).map((shortcut) => shortcut.accelerator)).toEqual(["CmdOrCtrl+N"]);
  });

  it("maps check entries to their checked state", () => {
    expect([...checkStates(menus)]).toEqual([["dark", true]]);
  });
});
