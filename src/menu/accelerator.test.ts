// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { matchesAccelerator } from "./accelerator";

it("distinguishes overlapping shortcuts and accepts physical keys on alternate layouts", () => {
  const folder = new KeyboardEvent("keydown", {
    ctrlKey: true,
    shiftKey: true,
    key: "Щ",
    code: "KeyO",
  });
  expect(matchesAccelerator(folder, "Shift+CmdOrCtrl+O")).toBe(true);
  expect(matchesAccelerator(folder, "CmdOrCtrl+O")).toBe(false);
  const back = new KeyboardEvent("keydown", { key: "ArrowLeft", metaKey: true, altKey: true });
  expect(matchesAccelerator(back, "CmdOrCtrl+Alt+Left")).toBe(true);
  expect(matchesAccelerator(back, "CmdOrCtrl+Alt+Right")).toBe(false);
});
