import { describe, expect, it } from "vitest";
import { isContainedDestination } from "./containment";
import { createFakeFileSystem } from "./fakePorts.testkit";

describe("isContainedDestination", () => {
  it("accepts existing and not-yet-created paths inside the root", async () => {
    const fs = createFakeFileSystem({ "/root/a.md": "" });
    expect(await isContainedDestination(fs, "/root", "/root/a.md")).toBe(true);
    expect(await isContainedDestination(fs, "/root", "/root/new/b.md")).toBe(true);
  });

  it("rejects paths outside the root or with parent segments", async () => {
    const fs = createFakeFileSystem();
    expect(await isContainedDestination(fs, "/root", "/other/a.md")).toBe(false);
    expect(await isContainedDestination(fs, "/root", "/root/../etc/a.md")).toBe(false);
  });

  it("rejects destinations that pass through a symlink", async () => {
    const fs = createFakeFileSystem({ "/root/link": "" });
    fs.files.get("/root/link")!.symlink = true;
    expect(await isContainedDestination(fs, "/root", "/root/link/a.md")).toBe(false);
  });
});
