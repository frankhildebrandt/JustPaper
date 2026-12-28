import { describe, expect, it } from "vitest";
import { displayName, renamePath, untitledCreatePath } from "./filename";

describe("displayName", () => {
  it("handles Windows paths and uppercase note extensions", () => {
    expect(displayName("C:\\vault\\HELLO.MD")).toBe("HELLO");
    expect(renamePath("C:\\vault\\Hello.md", "World")).toBe(
      "C:/vault/World.md",
    );
  });
});

describe("renamePath", () => {
  it("keeps a typst extension when the typed name has none", () => {
    expect(renamePath("/vault/Paper.typ", "Draft")).toBe("/vault/Draft.typ");
  });

  it("rejects empty or path-like names", () => {
    expect(renamePath("/vault/Hello.md", "")).toBeUndefined();
    expect(renamePath("/vault/Hello.md", "../escape")).toBeUndefined();
    expect(renamePath("/vault/Hello.md", "a/b")).toBeUndefined();
  });
});

describe("untitledCreatePath", () => {
  it("does not double a typed .md extension", () => {
    expect(untitledCreatePath("/vault", "Hello.md")).toBe("/vault/Hello.md");
  });

  it("creates a typst file when the template is a .typ note", () => {
    expect(untitledCreatePath("/vault", "Hello", "note.typ")).toBe(
      "/vault/Hello.typ",
    );
  });
});

describe("renamePath with dotted names", () => {
  it("appends the current extension when the suffix is a date part", () => {
    expect(renamePath("/vault/Hello.md", "Meeting 2024.05.01")).toBe(
      "/vault/Meeting 2024.05.01.md",
    );
  });

  it("keeps a typed plausible file extension", () => {
    expect(renamePath("/vault/Hello.md", "notes.txt")).toBe("/vault/notes.txt");
    expect(renamePath("/vault/Hello.md", "Paper.TYP")).toBe("/vault/Paper.TYP");
    expect(renamePath("/vault/Hello.md", "Chapter.markdown")).toBe("/vault/Chapter.markdown");
  });
});
