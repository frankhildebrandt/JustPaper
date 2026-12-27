import { expect, it } from "vitest";
import { location, wordCountLabel } from "./statusBar";

it("counts words without punctuation and uses the German singular", () => {
  expect(wordCountLabel("")).toBe("0 Wörter");
  expect(wordCountLabel("# Größe")).toBe("1 Wort");
  expect(wordCountLabel("Frank’s E-Mail – 2 Zeilen!")).toBe("4 Wörter");
});

it("shows project files relative to the project and other files from home", () => {
  expect(location("/Users/me/vault/a/b.md", "/Users/me/vault")).toBe("vault / a/b.md");
  expect(location("/Users/me/.config/x.lua", "/Users/me/vault")).toBe("~/.config/x.lua");
  expect(location("/etc/hosts", null)).toBe("/etc/hosts");
  expect(location(null, "/Users/me/vault")).toBe("vault");
});
