import { describe, expect, it } from "vitest";
import { isSafeProjectRelative, parentDir, relativeFromRoot } from "./projectPath";

describe("relativeFromRoot", () => {
  it("handles Windows separators and drive-letter case", () => {
    expect(relativeFromRoot("C:\\Notes", "c:\\Notes\\sub\\a.md")).toBe("sub/a.md");
  });

  it("rejects paths outside the root and sibling prefixes", () => {
    expect(relativeFromRoot("/p", "/other/a.md")).toBeUndefined();
    expect(relativeFromRoot("/p", "/p2/a.md")).toBeUndefined();
  });
});

describe("parentDir", () => {
  it("returns the folder or undefined at the top", () => {
    expect(parentDir("/p/sub/a.md")).toBe("/p/sub");
    expect(parentDir("/a.md")).toBeUndefined();
  });
});

describe("isSafeProjectRelative", () => {
  it("accepts nested paths that stay inside", () => {
    expect(isSafeProjectRelative("a/../b.md")).toBe(true);
  });

  it("rejects absolute, empty and escaping paths", () => {
    expect(isSafeProjectRelative("/etc/passwd")).toBe(false);
    expect(isSafeProjectRelative("C:/x.md")).toBe(false);
    expect(isSafeProjectRelative("")).toBe(false);
    expect(isSafeProjectRelative("../x.md")).toBe(false);
    expect(isSafeProjectRelative("a/../../x.md")).toBe(false);
  });
});
