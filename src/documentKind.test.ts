import { expect, it } from "vitest";
import { documentKind, documentLabel, isTextFile } from "./documentKind";

it("derives kind and label from the file name", () => {
  expect(documentKind(null)).toBe("markdown");
  expect(documentKind("/v/Note.MD")).toBe("markdown");
  expect(documentKind("/v/book.typ")).toBe("typst");
  expect(documentKind("/v/LICENSE")).toBe("text");
  expect(documentKind("/v/foo.d/README")).toBe("text");
  expect(documentKind("/home/.zshrc")).toBe("code");
  expect(documentLabel("/home/.config/hyprterm/config.lua")).toBe("Lua");
  expect(documentLabel("/v/data.xyz")).toBe("Code");
});

it("keeps images and unknown formats out of the file search", () => {
  expect(["a.md", "b.toml", "Dockerfile", "c.png", "d.bin"].filter(isTextFile)).toEqual([
    "a.md",
    "b.toml",
    "Dockerfile",
  ]);
});
