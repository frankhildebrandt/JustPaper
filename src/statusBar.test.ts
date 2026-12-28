import { expect, it } from "vitest";
import { location, saveState } from "./statusBar";

it("shows project files relative to the project and other files from home", () => {
  expect(location("/Users/me/vault/a/b.md", "/Users/me/vault")).toBe("vault / a/b.md");
  expect(location("/Users/me/.config/x.lua", "/Users/me/vault")).toBe("~/.config/x.lua");
  expect(location("/etc/hosts", null)).toBe("/etc/hosts");
  expect(location(null, "/Users/me/vault")).toBe("vault");
});

it("never promises a save that does not come", () => {
  expect(saveState("/a.md", false, true)).toBe("Gespeichert");
  expect(saveState("/a.md", true, true)).toBe("Wird gespeichert …");
  expect(saveState("/a.md", true, false)).toBe("Nicht gespeichert");
  expect(saveState("/a.md", false, false)).toBe("Nicht gespeichert");
  expect(saveState(null, true, false)).toBe("Nicht gespeichert");
  expect(saveState(null, false, false)).toBe("Neues Dokument");
});
