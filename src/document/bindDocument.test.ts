import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ATOMIC_TEMP_SUFFIX } from "./atomicWrite";
import {
  createFakeContent,
  createFakePorts,
  type FakeContent,
  type FakePorts,
} from "./fakePorts.testkit";
import { bindDocument } from "./index";
import type { DocumentBinding } from "./types";

const AUTOSAVE_MS = 800;

type Harness = { ports: FakePorts; content: FakeContent; doc: DocumentBinding };

function storedSession(root: string | null, lastFile: string | null): string {
  return JSON.stringify({ root, lastFile, carets: {}, typstMain: null });
}

async function settle(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
}

async function harness(files: Record<string, string>, project?: { root: string; lastFile?: string }): Promise<Harness> {
  const ports = createFakePorts(files);
  if (project) {
    ports.storageData.set("justpaper.project", storedSession(project.root, project.lastFile ?? null));
  }
  const content = createFakeContent();
  const doc = bindDocument(content, ports);
  await settle();
  return { ports, content, doc };
}

async function openFile(h: Harness, path: string): Promise<void> {
  h.ports.dialogs.nextPick = path;
  await h.doc.open();
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("bindDocument: rename", () => {
  it("refuses a case-only rename that would replace a distinct file on a case-sensitive volume", async () => {
    const h = await harness({ "/p/Note.md": "mine", "/p/note.md": "other" });
    await openFile(h, "/p/Note.md");
    expect(await h.doc.rename("note")).toBe(false);
    expect(h.ports.dialogs.errors).toEqual(["„note.md“ existiert bereits."]);
    expect(h.ports.fs.files.get("/p/note.md")?.text).toBe("other");
    expect(h.ports.fs.files.get("/p/Note.md")?.text).toBe("mine");
  });

  it("allows a case-only rename on a case-insensitive volume", async () => {
    const h = await harness({ "/p/Note.md": "mine" });
    h.ports.fs.caseInsensitive = true;
    await openFile(h, "/p/Note.md");
    expect(await h.doc.rename("note")).toBe(true);
    expect(h.doc.path()).toBe("/p/note.md");
    expect(h.ports.dialogs.errors).toEqual([]);
  });

  it("lands a queued save before renaming so the old path is not recreated", async () => {
    const h = await harness({ "/p/a.md": "v1" });
    await openFile(h, "/p/a.md");
    h.content.type("v2");
    const gate = h.ports.fs.gate(`/p/a.md${ATOMIC_TEMP_SUFFIX}`);
    const saving = h.doc.save();
    const renaming = h.doc.rename("b");
    await settle();
    gate.release();
    await Promise.all([saving, renaming]);
    expect(h.ports.fs.files.has("/p/a.md")).toBe(false);
    expect(h.ports.fs.files.get("/p/b.md")?.text).toBe("v2");
  });
});

describe("bindDocument: saving", () => {
  it("saves atomically through a temp file and keeps CRLF files CRLF", async () => {
    const h = await harness({ "/p/a.md": "one\r\ntwo" });
    await openFile(h, "/p/a.md");
    h.content.type("one\nthree");
    expect(await h.doc.save()).toBe(true);
    expect(h.ports.fs.writes).toEqual([`/p/a.md${ATOMIC_TEMP_SUFFIX}`]);
    expect(h.ports.fs.files.get("/p/a.md")?.text).toBe("one\r\nthree");
  });

  it("does not let autosave clobber a file changed on disk without a watch event", async () => {
    const h = await harness({ "/p/a.md": "base" });
    h.ports.dialogs.conflictChoice = "reload";
    await openFile(h, "/p/a.md");
    h.ports.fs.files.get("/p/a.md")!.text = "external";
    h.content.type("mine");
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
    await settle();
    expect(h.ports.dialogs.conflictsAsked).toEqual(["a.md"]);
    expect(h.ports.fs.files.get("/p/a.md")?.text).toBe("external");
    expect(h.content.getText()).toBe("external");
  });

  it("keeps the user's text when the conflict is resolved in its favour", async () => {
    const h = await harness({ "/p/a.md": "base" });
    h.ports.dialogs.conflictChoice = "keep";
    await openFile(h, "/p/a.md");
    h.ports.fs.files.get("/p/a.md")!.text = "external";
    h.content.type("mine");
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
    await settle();
    expect(h.ports.fs.files.get("/p/a.md")?.text).toBe("mine");
  });

  it("adopts the line ending of an externally reloaded file", async () => {
    const h = await harness({ "/p/a.md": "one\ntwo" });
    await openFile(h, "/p/a.md");
    h.ports.fs.files.get("/p/a.md")!.text = "one\r\nzwei";
    h.ports.fs.emit("/p/a.md");
    await settle();
    expect(h.content.getText()).toBe("one\nzwei");
    h.content.type("one\ndrei");
    await h.doc.save();
    expect(h.ports.fs.files.get("/p/a.md")?.text).toBe("one\r\ndrei");
  });
});

describe("bindDocument: watching", () => {
  it("tells the user once when external changes cannot be watched", async () => {
    const h = await harness({ "/p/a.md": "a", "/p/b.md": "b" });
    h.ports.fs.failWatch = true;
    await openFile(h, "/p/a.md");
    await settle();
    await openFile(h, "/p/b.md");
    await openFile(h, "/p/a.md");
    await settle();
    expect(h.ports.dialogs.errors).toEqual([
      "Änderungen von außen an „a.md“ werden nicht erkannt.",
      "Änderungen von außen an „b.md“ werden nicht erkannt.",
    ]);
  });
});

describe("bindDocument: closing and startup", () => {
  it("blocks closing when the user cancels the unsaved-changes question", async () => {
    const h = await harness({});
    h.content.type("draft");
    h.ports.dialogs.saveChoice = "cancel";
    expect(await h.ports.close()).toBe(false);
    h.ports.dialogs.saveChoice = "discard";
    expect(await h.ports.close()).toBe(true);
  });

  it("runs quit tasks once the user agreed to close", async () => {
    const h = await harness({});
    const ran: string[] = [];
    h.doc.addQuitTask(async () => {
      ran.push("install");
    });
    h.content.type("draft");
    h.ports.dialogs.saveChoice = "cancel";
    await h.ports.close();
    expect(ran).toEqual([]);
    h.ports.dialogs.saveChoice = "discard";
    expect(await h.ports.close()).toBe(true);
    expect(ran).toEqual(["install"]);
  });

  it("stops running a quit task after it was removed", async () => {
    const h = await harness({});
    let runs = 0;
    const remove = h.doc.addQuitTask(async () => {
      runs += 1;
    });
    remove();
    await h.ports.close();
    expect(runs).toBe(0);
  });

  it("does not replace text typed before the last file finished loading", async () => {
    const ports = createFakePorts({ "/p/a.md": "stored" });
    ports.storageData.set("justpaper.project", storedSession(null, "/p/a.md"));
    const content = createFakeContent();
    const doc = bindDocument(content, ports);
    content.type("typed early");
    await settle();
    expect(content.getText()).toBe("typed early");
    expect(doc.path()).toBeNull();
  });

  it("reopens the last file when the buffer is still empty", async () => {
    const h = await harness({ "/p/a.md": "stored" }, { root: "/p", lastFile: "/p/a.md" });
    expect(h.doc.path()).toBe("/p/a.md");
    expect(h.content.getText()).toBe("stored");
  });
});

describe("bindDocument: typst projects", () => {
  it("does not enter Typst mode when the main document cannot be read", async () => {
    const h = await harness({});
    h.ports.dialogs.nextPick = "/p/missing.typ";
    await h.doc.openTypstDocument();
    expect(h.doc.typstMain()).toBeNull();
    expect(h.ports.dialogs.errors).toEqual(["„missing.typ“ konnte nicht geöffnet werden."]);
  });
});

describe("bindDocument: wiki links", () => {
  it("opens viewer-safe attachments with the OS", async () => {
    const h = await harness({ "/p/a.md": "", "/p/scan.pdf": "" }, { root: "/p", lastFile: "/p/a.md" });
    h.ports.projectFiles = ["a.md"];
    h.ports.projectAssets = ["scan.pdf"];
    await h.doc.followWiki("scan.pdf");
    expect(h.ports.opened).toEqual(["/p/scan.pdf"]);
  });

  it("only reveals executable attachments instead of launching them", async () => {
    const h = await harness({ "/p/a.md": "", "/p/setup.command": "" }, { root: "/p", lastFile: "/p/a.md" });
    h.ports.projectFiles = ["a.md"];
    h.ports.projectAssets = ["setup.command"];
    await h.doc.followWiki("setup.command");
    expect(h.ports.opened).toEqual([]);
    expect(h.ports.revealed).toEqual(["/p/setup.command"]);
    expect(h.ports.dialogs.errors[0]).toContain("„setup.command“ wird aus Sicherheitsgründen");
  });

  it("reports an unreadable project instead of failing silently", async () => {
    const h = await harness({ "/p/a.md": "" }, { root: "/p", lastFile: "/p/a.md" });
    h.ports.projectError = new Error("project contains more than 50000 filesystem entries");
    await expect(h.doc.followWiki("Other")).resolves.toBeUndefined();
    expect(h.ports.dialogs.errors).toEqual(["Das Projekt konnte nicht gelesen werden."]);
  });

  it("creates a missing note inside the project and opens it", async () => {
    const h = await harness({ "/p/a.md": "" }, { root: "/p", lastFile: "/p/a.md" });
    h.ports.projectFiles = ["a.md"];
    await h.doc.followWiki("New Idea");
    expect(h.doc.path()).toBe("/p/New Idea.md");
    expect(h.ports.fs.files.get("/p/New Idea.md")?.text).toBe("");
  });
});
