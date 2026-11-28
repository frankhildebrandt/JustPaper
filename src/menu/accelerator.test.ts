import { describe, expect, it } from "vitest";
import { matchesAccelerator } from "./accelerator";

function keyEvent(
  key: string,
  mods: Partial<{
    ctrlKey: boolean;
    metaKey: boolean;
    shiftKey: boolean;
    altKey: boolean;
    code: string;
  }> = {},
): KeyboardEvent {
  return {
    key,
    code: mods.code ?? "",
    ctrlKey: mods.ctrlKey ?? false,
    metaKey: mods.metaKey ?? false,
    shiftKey: mods.shiftKey ?? false,
    altKey: mods.altKey ?? false,
  } as KeyboardEvent;
}

describe("matchesAccelerator", () => {
  it("matches the settings shortcut on the comma key", () => {
    expect(matchesAccelerator(keyEvent(",", { ctrlKey: true, code: "Comma" }), "CmdOrCtrl+,")).toBe(true);
    expect(matchesAccelerator(keyEvent(".", { ctrlKey: true, code: "Period" }), "CmdOrCtrl+,")).toBe(false);
  });

  it("matches CmdOrCtrl letter shortcuts", () => {
    expect(
      matchesAccelerator(keyEvent("s", { ctrlKey: true, code: "KeyS" }), "CmdOrCtrl+S"),
    ).toBe(true);
    expect(
      matchesAccelerator(keyEvent("s", { metaKey: true, code: "KeyS" }), "CmdOrCtrl+S"),
    ).toBe(true);
    expect(
      matchesAccelerator(keyEvent("s", { code: "KeyS" }), "CmdOrCtrl+S"),
    ).toBe(false);
  });

  it("matches shifted CmdOrCtrl shortcuts", () => {
    expect(
      matchesAccelerator(
        keyEvent("O", { ctrlKey: true, shiftKey: true, code: "KeyO" }),
        "Shift+CmdOrCtrl+O",
      ),
    ).toBe(true);
    expect(
      matchesAccelerator(
        keyEvent("O", { ctrlKey: true, code: "KeyO" }),
        "Shift+CmdOrCtrl+O",
      ),
    ).toBe(false);
  });

  it("matches function keys", () => {
    expect(matchesAccelerator(keyEvent("F11"), "F11")).toBe(true);
    expect(matchesAccelerator(keyEvent("F11", { ctrlKey: true }), "F11")).toBe(
      false,
    );
  });

  it("matches CmdOrCtrl+Alt arrow shortcuts", () => {
    expect(
      matchesAccelerator(
        keyEvent("ArrowLeft", {
          metaKey: true,
          altKey: true,
          code: "ArrowLeft",
        }),
        "CmdOrCtrl+Alt+Left",
      ),
    ).toBe(true);
    expect(
      matchesAccelerator(
        keyEvent("ArrowRight", {
          ctrlKey: true,
          altKey: true,
          code: "ArrowRight",
        }),
        "CmdOrCtrl+Alt+Right",
      ),
    ).toBe(true);
    expect(
      matchesAccelerator(
        keyEvent("ArrowLeft", { metaKey: true, code: "ArrowLeft" }),
        "CmdOrCtrl+Alt+Left",
      ),
    ).toBe(false);
  });
});
