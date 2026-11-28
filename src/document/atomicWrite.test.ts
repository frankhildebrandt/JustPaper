import { describe, expect, it } from "vitest";
import { ATOMIC_TEMP_SUFFIX, writeTextAtomically } from "./atomicWrite";
import { createFakeFileSystem } from "./fakePorts.testkit";

describe("writeTextAtomically", () => {
  it("writes through a sibling temp file and renames it over the target", async () => {
    const fs = createFakeFileSystem({ "/p/a.md": "old" });
    await writeTextAtomically(fs, "/p/a.md", "new");
    expect(fs.writes).toEqual([`/p/a.md${ATOMIC_TEMP_SUFFIX}`]);
    expect(fs.files.get("/p/a.md")?.text).toBe("new");
    expect(fs.files.has(`/p/a.md${ATOMIC_TEMP_SUFFIX}`)).toBe(false);
  });

  it("keeps the permission bits of the replaced file", async () => {
    const fs = createFakeFileSystem({ "/p/a.md": "old" });
    fs.files.get("/p/a.md")!.mode = 0o100600;
    await writeTextAtomically(fs, "/p/a.md", "new");
    expect(fs.files.get("/p/a.md")?.mode).toBe(0o600);
  });

  it("creates new files the same way", async () => {
    const fs = createFakeFileSystem();
    await writeTextAtomically(fs, "/p/new.md", "hi");
    expect(fs.files.get("/p/new.md")?.text).toBe("hi");
  });

  it("writes symlinked documents in place so the link survives", async () => {
    const fs = createFakeFileSystem({ "/p/link.md": "old" });
    fs.files.get("/p/link.md")!.symlink = true;
    await writeTextAtomically(fs, "/p/link.md", "new");
    expect(fs.writes).toEqual(["/p/link.md"]);
    expect(fs.files.get("/p/link.md")?.symlink).toBe(true);
  });

  it("falls back to an in-place write when the rename is refused", async () => {
    const fs = createFakeFileSystem({ "/p/a.md": "old" });
    fs.rename = async () => {
      throw new Error("EACCES");
    };
    await writeTextAtomically(fs, "/p/a.md", "new");
    expect(fs.files.get("/p/a.md")?.text).toBe("new");
  });
});
