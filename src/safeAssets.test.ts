import { describe, expect, it } from "vitest";
import { isViewableAsset, VIEWABLE_ASSET_EXTENSIONS } from "./safeAssets";

describe("isViewableAsset", () => {
  it("accepts documents, images, and media that only open in viewers", () => {
    for (const path of ["scan.pdf", "a/b/Photo.JPG", "clip.mp4", "deck.pptx"]) {
      expect(isViewableAsset(path), path).toBe(true);
    }
  });

  it("rejects files the OS could execute or script", () => {
    for (const path of [
      "setup.command",
      "run.sh",
      "x.app",
      "win.bat",
      "win.exe",
      "tool.jar",
      "install.pkg",
      "launcher.desktop",
      "page.html",
      "vector.svg",
      "link.fileloc",
      "macro.docm",
      "noextension",
      "trailingdot.",
    ]) {
      expect(isViewableAsset(path), path).toBe(false);
    }
  });

  it("keeps the extension list lowercase so lookups can normalise once", () => {
    for (const extension of VIEWABLE_ASSET_EXTENSIONS) {
      expect(extension).toBe(extension.toLowerCase());
    }
  });
});
