import { describe, expect, it } from "vitest";
import {
  incomingWikiLinks,
  isWikiAssetTarget,
  outgoingWikiLinks,
  parseWikiLink,
  resolveWikiLink,
  wikiCreatePath,
  wikiLinkAt,
  wikiLinksIn,
  wikiTargetFor,
} from "./wikiLink";

describe("parseWikiLink", () => {
  it("does not rescan nested openers as one malformed link", () => {
    expect(parseWikiLink("[[broken [[valid]]", 0)).toBeUndefined();
    expect(wikiLinksIn("[[broken [[valid]]")).toEqual([
      { target: "valid", alias: undefined, from: 9, to: 18 },
    ]);
  });

  it("handles long runs of unmatched openers", () => {
    const source = "[[".repeat(500_000);
    expect(wikiLinksIn(source)).toEqual([]);
  });
});

describe("resolveWikiLink", () => {
  it("picks the shortest path when several basenames match", () => {
    expect(resolveWikiLink("A", ["deep/nested/A.md", "A.md", "other/A.md"])).toBe("A.md");
  });

  it("matches an extensionless target to a PDF when no note exists", () => {
    expect(resolveWikiLink("scan", ["Hello.md"], ["scan.pdf"])).toBe("scan.pdf");
  });

  it("treats .markdown files as notes", () => {
    expect(resolveWikiLink("Chapter", ["deep/Chapter.markdown"])).toBe("deep/Chapter.markdown");
    expect(isWikiAssetTarget("Chapter.markdown")).toBe(false);
    expect(wikiCreatePath("Chapter.markdown", "/vault", null)).toBe("/vault/Chapter.markdown");
  });

  it("prefers a note over an attachment with the same stem", () => {
    expect(resolveWikiLink("scan", ["scan.md"], ["scan.pdf"])).toBe("scan.md");
  });
});

describe("files that share a stem", () => {
  const files = ["b/Kapitel.markdown", "b/Kapitel.md", "b/Kapitel.txt", "Kapitel.md", "b/Note.md"];

  it("opens the file a target names with its extension", () => {
    const open = (target: string) => resolveWikiLink(target, files, [], "b/Note.md");
    expect(["Kapitel.md", "Kapitel.markdown", "b/Kapitel.txt", "./Kapitel.md"].map(open)).toEqual([
      "b/Kapitel.md",
      "b/Kapitel.markdown",
      "b/Kapitel.txt",
      "Kapitel.md",
    ]);
    expect(open("Kapitel")).toBe("b/Kapitel.md");
  });

  it("lists an incoming link only for the file it names", () => {
    const notes = [{ path: "b/Note.md", content: "[[Kapitel.md]]" }];
    expect(incomingWikiLinks("b/Kapitel.md", notes, files)).toHaveLength(1);
    expect(incomingWikiLinks("b/Kapitel.markdown", notes, files)).toEqual([]);
  });

  it("finds a target for every file, as short as possible", () => {
    const targets = files.map((file) => wikiTargetFor(file, files, "b/Note.md"));
    expect(targets).toEqual(["b/Kapitel.markdown", "b/Kapitel", "b/Kapitel.txt", "./Kapitel.md", "b/Note"]);
    expect(targets.map((target) => resolveWikiLink(target, files, [], "b/Note.md"))).toEqual(files);
  });
});

describe("wikiCreatePath", () => {
  it("creates beside the current file when the target has no slash", () => {
    expect(wikiCreatePath("Note", "/vault", "/vault/sub/Hello.md")).toBe("/vault/sub/Note.md");
  });

  it("falls back to the project root when the open file is elsewhere", () => {
    expect(wikiCreatePath("Note", "/vault", "/outside/Hello.md")).toBe("/vault/Note.md");
  });

  it("keeps a non-note extension instead of appending .md", () => {
    expect(wikiCreatePath("scan.pdf", "/vault", "/vault/Hello.md")).toBe("/vault/scan.pdf");
  });

  it("normalizes safe dot segments inside the project", () => {
    expect(wikiCreatePath("folder/../Note", "/vault", "/vault/Hello.md")).toBe(
      "/vault/Note.md",
    );
    expect(wikiCreatePath("folder\\Note", "C:\\vault", "C:\\vault\\Hello.md")).toBe(
      "C:/vault/folder/Note.md",
    );
  });

  it("rejects traversal and absolute targets", () => {
    expect(wikiCreatePath("../outside", "/vault", "/vault/Hello.md")).toBeUndefined();
    expect(wikiCreatePath("..\\outside", "/vault", "/vault/Hello.md")).toBeUndefined();
    expect(wikiCreatePath("folder/../../outside", "/vault", null)).toBeUndefined();
    expect(wikiCreatePath("/outside", "/vault", null)).toBeUndefined();
    expect(wikiCreatePath("C:\\outside", "C:\\vault", null)).toBeUndefined();
    expect(wikiCreatePath("C:outside", "C:\\vault", null)).toBeUndefined();
  });
});

describe("outgoingWikiLinks", () => {
  const files = ["Hello.md", "folder/Note.md"];

  it("keeps the alias from the first occurrence", () => {
    expect(outgoingWikiLinks("[[Hello|shown]] then [[Hello]]", files)).toEqual([
      { target: "Hello", alias: "shown", path: "Hello.md" },
    ]);
  });

  it("resolves a PDF against the asset list", () => {
    expect(outgoingWikiLinks("[[scan.pdf]]", files, ["scan.pdf"])).toEqual([
      { target: "scan.pdf", alias: undefined, path: "scan.pdf" },
    ]);
  });
});

describe("incomingWikiLinks", () => {
  const files = ["Hello.md", "folder/Note.md", "Other.md"];

  it("lists other notes whose wiki links resolve to the current file", () => {
    expect(
      incomingWikiLinks(
        "Hello.md",
        [
          { path: "Hello.md", content: "self [[Hello]]" },
          { path: "Other.md", content: "see [[Hello]] here" },
          { path: "folder/Note.md", content: "intro\r\n[[Hello|shown]]\r\nend\r\n[[Hello]]" },
        ],
        files,
      ),
    ).toEqual([
      {
        path: "Other.md",
        line: 1,
        text: "see [[Hello]] here",
      },
      {
        path: "folder/Note.md",
        line: 2,
        text: "[[Hello|shown]]",
      },
      { path: "folder/Note.md", line: 4, text: "[[Hello]]" },
    ]);
  });
});

describe("dotted wiki targets", () => {
  it("treats version and date names as notes, not assets", () => {
    expect(isWikiAssetTarget("v1.2")).toBe(false);
    expect(isWikiAssetTarget("Meeting 2024.05.01")).toBe(false);
    expect(isWikiAssetTarget("Dr. Smith")).toBe(false);
    expect(isWikiAssetTarget("scan.pdf")).toBe(true);
  });

  it("creates markdown notes for dotted names", () => {
    expect(wikiCreatePath("v1.2", "/vault", null)).toBe("/vault/v1.2.md");
    expect(wikiCreatePath("Meeting 2024.05.01", "/vault", null)).toBe(
      "/vault/Meeting 2024.05.01.md",
    );
    expect(wikiCreatePath("scan.pdf", "/vault", null)).toBe("/vault/scan.pdf");
  });

  it("resolves a dotted note name and does not strip its last segment", () => {
    expect(resolveWikiLink("v1.2", ["v1.2.md"])).toBe("v1.2.md");
    expect(resolveWikiLink("v1.2", [], ["v1.pdf"])).toBeUndefined();
  });
});

describe("resolveWikiLink from a note", () => {
  const files = ["A.md", "projects/x/A.md", "projects/x/Note.md"];

  it("prefers a same-folder match over a shorter path", () => {
    expect(resolveWikiLink("A", files, [], "projects/x/Note.md")).toBe("projects/x/A.md");
  });

  it("uses the linking note's folder for incoming links", () => {
    expect(
      incomingWikiLinks(
        "projects/x/A.md",
        [
          { path: "projects/x/Note.md", content: "[[A]]" },
          { path: "Root.md", content: "[[A]]" },
        ],
        files,
      ).map((hit) => hit.path),
    ).toEqual(["projects/x/Note.md"]);
  });
});

describe("wiki links in code", () => {
  it("ignores links inside double-backtick spans", () => {
    expect(wikiLinksIn("``a ` [[Hidden]]`` [[Shown]]").map((l) => l.target)).toEqual([
      "Shown",
    ]);
  });

  it("ignores links inside fenced code blocks", () => {
    const source = "[[One]]\n```\n[[Hidden]]\n```\n[[Two]]";
    expect(wikiLinksIn(source).map((l) => l.target)).toEqual(["One", "Two"]);
  });

  it("keeps links after an unmatched backtick", () => {
    expect(wikiLinksIn("a ` b [[Shown]]").map((l) => l.target)).toEqual(["Shown"]);
  });

  it("does not report a code link at the caret", () => {
    expect(wikiLinkAt("`[[Hidden]]`", 4)).toBeUndefined();
  });

  it("skips code links for incoming links", () => {
    expect(
      incomingWikiLinks(
        "A.md",
        [{ path: "B.md", content: "```\n[[A]]\n```" }],
        ["A.md", "B.md"],
      ),
    ).toEqual([]);
  });
});
