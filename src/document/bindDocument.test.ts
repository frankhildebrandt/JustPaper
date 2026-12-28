import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ATOMIC_TEMP_SUFFIX } from "./atomicWrite";
import { createFakeContent, createFakePorts } from "./fakePorts.testkit";
import { AUTOSAVE_MS, harness, openFile, settle, storedSession, type Harness } from "./harness.testkit";
import { bindDocument } from "./index";
import type { ConflictChoice } from "./ports";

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

describe("bindDocument: naming a new document in a project", () => {
  /** Names the draft "name" and runs `meanwhile` while the name is looked up. */
  async function nameDuring(meanwhile: (h: Harness) => unknown): Promise<[Harness, boolean]> {
    const h = await harness({ "/p/b.md": "b" }, { root: "/p" });
    h.ports.dialogs.saveChoice = "discard";
    h.content.type("draft");
    const { exists } = h.ports.fs;
    vi.spyOn(h.ports.fs, "exists").mockImplementationOnce(async (path) => {
      void meanwhile(h);
      await settle();
      return exists(path);
    });
    const isNamed = await h.doc.rename("name");
    await settle();
    return [h, isNamed];
  }

  it("does not copy the document that is opened meanwhile", async () => {
    const [h, isNamed] = await nameDuring((opened) => opened.doc.openRecent("/p/b.md"));
    expect(isNamed).toBe(true);
    expect(h.ports.fs.files.get("/p/name.md")?.text).toBe("draft");
    expect([h.doc.path(), h.content.getText()]).toEqual(["/p/b.md", "b"]);
  });

  it("writes nothing when the last document is restored meanwhile", async () => {
    const ports = createFakePorts({ "/p/b.md": "b" });
    ports.storageData.set("justpaper.project", storedSession("/p", "/p/b.md"));
    const restoring = ports.fs.gateRead("/p/b.md");
    const doc = bindDocument(createFakeContent(), ports);
    const { exists } = ports.fs;
    vi.spyOn(ports.fs, "exists").mockImplementationOnce(async (path) => {
      restoring.release();
      await settle();
      return exists(path);
    });
    expect(await doc.rename("name")).toBe(false);
    expect([doc.path(), ports.fs.writes]).toEqual(["/p/b.md", []]);
  });

  it("saves what is typed meanwhile", async () => {
    const [h, isNamed] = await nameDuring(({ content }) => content.type("draft and more"));
    expect(isNamed).toBe(true);
    expect(h.ports.fs.files.get("/p/name.md")?.text).toBe("draft and more");
  });
});

it("leaves a document alone that was opened while another one is being renamed", async () => {
  const h = await harness({ "/p/a.md": "a", "/p/b.md": "b" });
  await openFile(h, "/p/a.md");
  const slowOpen = h.ports.fs.gateRead("/p/b.md");
  const opening = h.doc.openRecent("/p/b.md");
  await settle();
  const move = h.ports.fs.rename;
  let finishMove = (): void => undefined;
  vi.spyOn(h.ports.fs, "rename").mockImplementationOnce(async (from, to) => {
    await new Promise<void>((resolve) => {
      finishMove = resolve;
    });
    await move(from, to);
  });
  const renaming = h.doc.rename("c");
  await settle();
  slowOpen.release();
  await settle();
  finishMove();
  await opening;
  expect(await renaming).toBe(true);
  expect(h.doc.path()).toBe("/p/b.md");
  expect(h.ports.fs.files.get("/p/b.md")?.text).toBe("b");
  await h.doc.goBack();
  expect(h.doc.path()).toBe("/p/c.md");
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

  it("saves on its own what was typed while a new document got its file", async () => {
    const h = await harness({});
    h.content.type("first");
    h.ports.dialogs.nextPick = "/p/a.md";
    const gate = h.ports.fs.gate(`/p/a.md${ATOMIC_TEMP_SUFFIX}`);
    const saving = h.doc.save();
    await settle();
    h.content.type("first and more");
    gate.release();
    expect(await saving).toBe(true);
    expect(h.ports.fs.files.get("/p/a.md")?.text).toBe("first");
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
    expect(h.ports.fs.files.get("/p/a.md")?.text).toBe("first and more");
    expect(h.doc.isDirty()).toBe(false);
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

  it("touches neither version when the conflict is put off, and asks again on the next save", async () => {
    const h = await harness({ "/p/a.md": "base" });
    h.ports.dialogs.conflictChoice = "cancel";
    await openFile(h, "/p/a.md");
    h.ports.fs.files.get("/p/a.md")!.text = "external";
    h.content.type("mine");
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
    await settle();
    expect([h.ports.fs.files.get("/p/a.md")?.text, h.content.getText()]).toEqual(["external", "mine"]);
    expect([h.doc.isDirty(), h.doc.savesItself()]).toEqual([true, false]);
    h.ports.dialogs.conflictChoice = "keep";
    expect(await h.doc.save()).toBe(true);
    expect(h.ports.fs.files.get("/p/a.md")?.text).toBe("mine");
    expect(h.ports.dialogs.conflictsAsked).toEqual(["a.md", "a.md"]);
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

describe("bindDocument: saving over a file changed outside the app", () => {
  const PATH = "/p/a.md";
  const TEMP = `${PATH}${ATOMIC_TEMP_SUFFIX}`;

  /** Opens the file, changes it on disk without a watch event and types `typed`. */
  async function diverged(typed?: string): Promise<Harness> {
    const h = await harness({ [PATH]: "base" });
    await openFile(h, PATH);
    h.ports.fs.files.get(PATH)!.text = "external";
    if (typed !== undefined) {
      h.content.type(typed);
    }
    return h;
  }

  const diskText = (h: Harness): string | undefined => h.ports.fs.files.get(PATH)?.text;

  function failWrites(h: Harness): void {
    vi.spyOn(h.ports.fs, "writeText").mockRejectedValue(new Error("disk full"));
  }

  /** Leaves the conflict question open until the returned function answers it. */
  function holdQuestion(h: Harness): (choice: ConflictChoice) => void {
    let answer: (choice: ConflictChoice) => void = () => undefined;
    h.ports.dialogs.askReloadExternalChange = (name) => {
      h.ports.dialogs.conflictsAsked.push(name);
      return new Promise((resolve) => {
        answer = resolve;
      });
    };
    return (choice) => answer(choice);
  }

  it.each([
    { choice: "keep", text: "mine" },
    { choice: "reload", text: "external" },
  ] as const)("asks once before saving and follows the answer $choice", async ({ choice, text }) => {
    const h = await diverged("mine");
    h.ports.dialogs.conflictChoice = choice;
    expect(await h.doc.save()).toBe(true);
    expect(h.ports.dialogs.conflictsAsked).toEqual(["a.md"]);
    expect(diskText(h)).toBe(text);
    expect(h.content.getText()).toBe(text);
    expect(h.doc.isDirty()).toBe(false);
  });

  it("reloads an unchanged buffer instead of writing the old text back", async () => {
    const h = await diverged();
    expect(await h.doc.save()).toBe(true);
    expect(h.ports.dialogs.conflictsAsked).toEqual([]);
    expect(h.ports.fs.writes).toEqual([]);
    expect(h.content.getText()).toBe("external");
    expect(h.doc.isDirty()).toBe(false);
  });

  it.each([
    { choice: "keep", text: "mine" },
    { choice: "reload", text: "external" },
  ] as const)("waits for an open question answered with $choice", async ({ choice, text }) => {
    const h = await diverged("mine");
    const answer = holdQuestion(h);
    h.ports.fs.emit(PATH);
    await settle();
    const saves = Promise.all([h.doc.save(), h.doc.save()]);
    await settle();
    expect(h.ports.fs.writes).toEqual([]);
    answer(choice);
    expect(await saves).toEqual([true, true]);
    expect(h.ports.dialogs.conflictsAsked).toEqual(["a.md"]);
    expect(diskText(h)).toBe(text);
  });

  it("asks once when the watch event arrives together with the save", async () => {
    const h = await diverged("mine");
    const answer = holdQuestion(h);
    const saving = h.doc.save();
    h.ports.fs.emit(PATH);
    await settle();
    answer("keep");
    expect(await saving).toBe(true);
    expect(h.ports.dialogs.conflictsAsked).toEqual(["a.md"]);
    expect(diskText(h)).toBe("mine");
  });

  it.each([
    { choice: "keep", text: "mine" },
    { choice: "reload", text: "external" },
  ] as const)("asks nothing else on closing once the conflict is settled with $choice", async ({ choice, text }) => {
    const h = await diverged("mine");
    const answer = holdQuestion(h);
    const askSave = vi.spyOn(h.ports.dialogs, "askSaveChanges");
    const closing = h.ports.close();
    await settle();
    expect(diskText(h)).toBe("external");
    answer(choice);
    expect(await closing).toBe(true);
    expect(askSave).not.toHaveBeenCalled();
    expect(h.ports.dialogs.conflictsAsked).toEqual(["a.md"]);
    expect(diskText(h)).toBe(text);
  });

  it.each([
    { choice: "keep", text: "mine" },
    { choice: "reload", text: "external" },
  ] as const)("settles a conflict that saving on close runs into with $choice", async ({ choice, text }) => {
    const h = await harness({ [PATH]: "base" });
    await openFile(h, PATH);
    h.content.type("mine");
    vi.spyOn(h.ports.fs, "writeText").mockRejectedValueOnce(new Error("disk full"));
    h.ports.dialogs.askSaveChanges = async () => {
      h.ports.fs.files.get(PATH)!.text = "external";
      return "save";
    };
    const answer = holdQuestion(h);
    const closing = h.ports.close();
    await settle();
    expect(diskText(h)).toBe("external");
    answer(choice);
    expect(await closing).toBe(true);
    expect(h.ports.dialogs.conflictsAsked).toEqual(["a.md"]);
    expect(diskText(h)).toBe(text);
  });

  it("keeps the window open when keeping the own text cannot be written", async () => {
    const h = await diverged("mine");
    h.ports.dialogs.saveChoice = "save";
    failWrites(h);
    expect(await h.ports.close()).toBe(false);
    expect(h.ports.dialogs.errors).toContain("„a.md“ konnte nicht gespeichert werden.");
    expect(diskText(h)).toBe("external");
    expect(h.content.getText()).toBe("mine");
    expect(h.doc.isDirty()).toBe(true);
  });

  it("does not mistake its own queued save for a change from outside", async () => {
    const h = await harness({ [PATH]: "base" });
    h.ports.fs.failWatch = true;
    await openFile(h, PATH);
    const gate = h.ports.fs.gate(TEMP);
    h.content.type("first");
    const first = h.doc.save();
    await settle();
    h.content.type("second");
    const second = h.doc.save();
    gate.release();
    expect(await Promise.all([first, second])).toEqual([true, true]);
    expect(h.ports.dialogs.conflictsAsked).toEqual([]);
    expect(diskText(h)).toBe("second");
  });

  it("shares one question between two quick saves although the first read is slow", async () => {
    const h = await diverged("mine");
    const check = h.ports.fs.gateRead(PATH);
    const first = h.doc.save();
    await settle();
    const slowRead = h.ports.fs.gateRead(PATH);
    check.release();
    await settle();
    const second = h.doc.save();
    await settle();
    slowRead.release();
    expect(await Promise.all([first, second])).toEqual([true, true]);
    expect(h.ports.dialogs.conflictsAsked).toEqual(["a.md"]);
    expect(diskText(h)).toBe("mine");
    expect(h.content.getText()).toBe("mine");
  });

  it("keeps the order of a slow read and a later save", async () => {
    const h = await harness({ [PATH]: "base" });
    await openFile(h, PATH);
    const slowRead = h.ports.fs.gateRead(PATH);
    h.ports.fs.emit(PATH);
    await settle();
    h.content.type("mine");
    const saving = h.doc.save();
    await settle();
    slowRead.release();
    expect(await saving).toBe(true);
    expect(h.content.getText()).toBe("mine");
    expect(diskText(h)).toBe("mine");
  });

  it("writes the text of the moment, not of the key press, after a slow read", async () => {
    const h = await harness({ [PATH]: "base" });
    await openFile(h, PATH);
    h.ports.fs.files.get(PATH)!.text = "base!";
    const slowRead = h.ports.fs.gateRead(PATH);
    const saving = h.doc.save();
    await settle();
    h.content.type("base!");
    h.ports.fs.emit(PATH);
    await settle();
    slowRead.release();
    expect(await saving).toBe(true);
    await settle();
    expect(diskText(h)).toBe("base!");
    expect(h.doc.isDirty()).toBe(false);
  });

  it.each([
    { typed: undefined, asked: [], text: "external" },
    { typed: "mine", asked: ["a.md"], text: "mine" },
  ])("does not settle a save with an older read of the watcher (typed: $typed)", async ({ typed, asked, text }) => {
    const h = await harness({ [PATH]: "base" });
    await openFile(h, PATH);
    const slowRead = h.ports.fs.gateRead(PATH);
    h.ports.fs.emit(PATH);
    await settle();
    h.ports.fs.files.get(PATH)!.text = "external";
    if (typed !== undefined) {
      h.content.type(typed);
    }
    const saving = h.doc.save();
    await settle();
    slowRead.release();
    expect(await saving).toBe(true);
    expect(h.ports.dialogs.conflictsAsked).toEqual(asked);
    expect(h.content.getText()).toBe(text);
    expect(diskText(h)).toBe(text);
  });

  it("saves text that was changed back during a slow write", async () => {
    const h = await harness({ [PATH]: "base" });
    await openFile(h, PATH);
    h.content.type("first");
    const gate = h.ports.fs.gate(TEMP);
    const saving = h.doc.save();
    await settle();
    h.content.type("base");
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
    gate.release();
    expect(await saving).toBe(true);
    await settle();
    expect(diskText(h)).toBe("base");
    expect(h.doc.isDirty()).toBe(false);
  });

  it("writes the text confirmed in Save As although the open file is reloaded first", async () => {
    const h = await harness({ [PATH]: "one\r\ntwo" });
    await openFile(h, PATH);
    h.ports.fs.files.get(PATH)!.text = "";
    const slowRead = h.ports.fs.gateRead(PATH);
    h.ports.fs.emit(PATH);
    await settle();
    h.ports.dialogs.nextPick = "/p/c.md";
    const saving = h.doc.saveAs();
    await settle();
    slowRead.release();
    expect(await saving).toBe(true);
    expect(h.ports.fs.files.get("/p/c.md")?.text).toBe("one\r\ntwo");
  });

  it("saves text typed while the kept text was being written without another key", async () => {
    const h = await diverged("mine");
    const answer = holdQuestion(h);
    const saving = h.doc.save();
    await settle();
    const gate = h.ports.fs.gate(TEMP);
    answer("keep");
    await settle();
    h.content.type("mine and more");
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
    gate.release();
    expect(await saving).toBe(true);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
    expect(diskText(h)).toBe("mine and more");
    expect(h.doc.isDirty()).toBe(false);
  });

  it("keeps saving another file while the question about the previous one is open", async () => {
    const h = await harness({ [PATH]: "base", "/p/b.md": "other" });
    await openFile(h, PATH);
    h.content.type("mine");
    vi.spyOn(h.ports.fs, "writeText").mockRejectedValueOnce(new Error("disk full"));
    const slowPick = h.ports.fs.gateRead("/p/b.md");
    const switching = h.doc.openRecent("/p/b.md");
    await settle();
    h.ports.fs.files.get(PATH)!.text = "external";
    holdQuestion(h);
    h.ports.fs.emit(PATH);
    await settle();
    slowPick.release();
    await switching;
    h.content.type("other and more");
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
    expect(h.ports.dialogs.conflictsAsked).toEqual(["a.md"]);
    expect(h.ports.fs.files.get("/p/b.md")?.text).toBe("other and more");
    expect(diskText(h)).toBe("external");
  });

  it("does not hold up saving while an error is shown", async () => {
    const h = await harness({ [PATH]: "base" });
    await openFile(h, PATH);
    h.content.type("mine");
    vi.spyOn(h.ports.fs, "writeText").mockRejectedValueOnce(new Error("disk full"));
    h.ports.dialogs.showError = () => new Promise(() => undefined);
    void h.doc.save();
    await settle();
    void h.doc.save();
    await settle();
    expect(diskText(h)).toBe("mine");
  });

  it("follows a change reported while an earlier one is being settled", async () => {
    const h = await diverged("mine");
    const answer = holdQuestion(h);
    const saving = h.doc.save();
    await settle();
    const slowRead = h.ports.fs.gateRead(PATH);
    answer("reload");
    await settle();
    h.ports.fs.files.get(PATH)!.text = "newer";
    h.ports.fs.emit(PATH);
    slowRead.release();
    expect(await saving).toBe(true);
    await settle();
    expect(h.content.getText()).toBe("newer");
  });

  it("keeps text typed after the user chose to reload", async () => {
    const h = await diverged("mine");
    const answer = holdQuestion(h);
    const saving = h.doc.save();
    await settle();
    const slowRead = h.ports.fs.gateRead(PATH);
    answer("reload");
    await settle();
    h.content.type("mine and more");
    slowRead.release();
    expect(await saving).toBe(false);
    expect(h.content.getText()).toBe("mine and more");
    expect(h.doc.isDirty()).toBe(true);
  });

  it.each(["close", "switch"] as const)("asks again about text typed while saving for a %s", async (way) => {
    const h = await harness({ "/p/b.md": "other" });
    h.content.type("draft");
    h.ports.dialogs.nextPick = PATH;
    const askSave = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue("save");
    const gate = h.ports.fs.gate(TEMP);
    const leaving = way === "close" ? h.ports.close() : h.doc.openRecent("/p/b.md");
    await settle();
    h.content.type("draft and more");
    gate.release();
    await leaving;
    expect(askSave).toHaveBeenCalledTimes(2);
    expect(diskText(h)).toBe("draft and more");
  });

  it("renames only after a conflict and the write that ends it", async () => {
    const h = await diverged("mine");
    const answer = holdQuestion(h);
    const check = h.ports.fs.gateRead(PATH);
    const saving = h.doc.save();
    const renaming = h.doc.rename("b");
    await settle();
    check.release();
    await settle();
    expect(h.doc.path()).toBe(PATH);
    const gate = h.ports.fs.gate(TEMP);
    answer("keep");
    await settle();
    expect(h.doc.path()).toBe(PATH);
    gate.release();
    expect(await Promise.all([saving, renaming])).toEqual([true, true]);
    expect(h.ports.fs.files.has(PATH)).toBe(false);
    expect(h.ports.fs.files.get("/p/b.md")?.text).toBe("mine");
  });

  it("renames only after a second change reported during a slow read is settled", async () => {
    const h = await harness({ [PATH]: "base" });
    await openFile(h, PATH);
    vi.spyOn(h.ports.fs, "writeText").mockRejectedValueOnce(new Error("disk full"));
    h.content.type("mine");
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
    const answer = holdQuestion(h);
    const slowRead = h.ports.fs.gateRead(PATH);
    h.ports.fs.emit(PATH);
    await settle();
    h.ports.fs.files.get(PATH)!.text = "external";
    h.ports.fs.emit(PATH);
    const renaming = h.doc.rename("b");
    await settle();
    slowRead.release();
    await settle();
    expect(h.doc.path()).toBe(PATH);
    expect(h.ports.dialogs.conflictsAsked).toEqual(["a.md"]);
    answer("keep");
    expect(await renaming).toBe(true);
    await settle();
    expect(h.ports.fs.files.has(PATH)).toBe(false);
    expect(h.ports.fs.files.get("/p/b.md")?.text).toBe("mine");
  });

  it("counts text that another program wrote identically as saved", async () => {
    const h = await harness({ [PATH]: "base" });
    await openFile(h, PATH);
    h.content.type("same");
    h.ports.fs.files.get(PATH)!.text = "same";
    h.ports.fs.emit(PATH);
    await settle();
    expect(h.doc.isDirty()).toBe(false);
    h.content.type("base");
    expect(h.doc.isDirty()).toBe(true);
  });

  it("recreates a deleted file without asking", async () => {
    const h = await harness({ [PATH]: "base" });
    await openFile(h, PATH);
    h.ports.fs.files.delete(PATH);
    const saving = h.doc.save();
    await vi.advanceTimersByTimeAsync(1000);
    expect(await saving).toBe(true);
    expect(h.ports.dialogs.conflictsAsked).toEqual([]);
    expect(diskText(h)).toBe("base");
  });

  it("lets Save As replace the changed file, as the system already asked", async () => {
    const h = await diverged("mine");
    h.ports.dialogs.nextPick = PATH;
    expect(await h.doc.saveAs()).toBe(true);
    expect(h.ports.dialogs.conflictsAsked).toEqual([]);
    expect(diskText(h)).toBe("mine");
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
  it("keeps the window open and defers quit tasks until the user can discard a draft", async () => {
    const h = await harness({});
    const ran: string[] = [];
    h.doc.addQuitTask(async () => {
      ran.push("install");
    });
    h.content.type("draft");
    h.ports.dialogs.saveChoice = "cancel";
    expect(await h.ports.close()).toBe(false);
    expect(ran).toEqual([]);
    h.ports.dialogs.saveChoice = "discard";
    expect(await h.ports.close()).toBe(true);
    expect(ran).toEqual(["install"]);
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

  it("restores each caret across a rename, a fast switch and an offline file change", async () => {
    const h = await harness(
      { "/p/a.md": "first note", "/p/b.md": "second note" },
      { root: "/p" },
    );
    await openFile(h, "/p/a.md");
    h.content.setCaretOffset(5);
    await h.doc.rename("renamed");
    h.content.setCaretOffset(6);
    await h.doc.openRecent("/p/b.md");
    h.content.setCaretOffset(9);
    h.doc.disconnect();

    h.ports.fs.files.get("/p/b.md")!.text = "new";
    const content = createFakeContent();
    const reopened = bindDocument(content, h.ports);
    await settle();
    expect(reopened.projectRoot()).toBe("/p");
    expect(reopened.path()).toBe("/p/b.md");
    expect(content.getText()).toBe("new");
    expect(content.getCaretOffset()).toBe(3);
    expect(reopened.recents()).toEqual(["/p/b.md", "/p/renamed.md"]);
    await reopened.openRecent("/p/renamed.md");
    expect(content.getCaretOffset()).toBe(6);
    reopened.disconnect();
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

it("searches unsaved Typst includes, reads each file once and stops at the result limit", async () => {
  const h = await harness({
    "/p/main.typ": "= Last save",
    "/p/first.typ": "match\n".repeat(200),
    "/p/last.typ": "match",
  });
  h.ports.dialogs.nextPick = "/p/main.typ";
  await h.doc.openTypstDocument();
  await settle();
  h.content.type('match\n#include "first.typ"\n#include "last.typ"');
  await settle();
  const read = vi.spyOn(h.ports.fs, "readText");
  expect(await h.doc.search("  ")).toEqual([]);
  expect(read).not.toHaveBeenCalled();
  const hits = await h.doc.search("MATCH");
  expect(hits).toHaveLength(200);
  expect(hits[0]).toEqual({ path: "main.typ", line: 1, text: "match" });
  expect(hits.at(-1)).toEqual({ path: "first.typ", line: 199, text: "match" });
  expect(read.mock.calls).toEqual([["/p/first.typ"]]);
  read.mockClear();
  expect((await h.doc.readNotes()).map((note) => note.path)).toEqual([
    "main.typ",
    "first.typ",
    "last.typ",
  ]);
  expect(read.mock.calls).toEqual([["/p/first.typ"], ["/p/last.typ"]]);
});

it("searches the unsaved text of a Typst document picked with Windows separators", async () => {
  const main = "C:\\p\\main.typ";
  const h = await harness({ [main]: "= Last save", "C:/p/main.typ": "= Last save" });
  h.ports.dialogs.nextPick = main;
  await h.doc.openTypstDocument();
  h.content.type("typed just now");
  expect(await h.doc.search("just now")).toEqual([{ path: "main.typ", line: 1, text: "typed just now" }]);
});

describe("bindDocument: wiki links", () => {
  it("opens viewer-safe attachments with the OS", async () => {
    const h = await harness(
      { "/p/a.md": "", "/p/scan.pdf": "" },
      { root: "/p", lastFile: "/p/a.md" },
    );
    h.ports.projectFiles = ["a.md"];
    h.ports.projectAssets = ["scan.pdf"];
    await h.doc.followWiki("scan.pdf");
    expect(h.ports.opened).toEqual(["/p/scan.pdf"]);
  });

  it("only reveals executable attachments instead of launching them", async () => {
    const h = await harness(
      { "/p/a.md": "", "/p/setup.command": "" },
      { root: "/p", lastFile: "/p/a.md" },
    );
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

describe("bindDocument: several windows", () => {
  const PROJECT_KEY = "justpaper.project";

  it("shows the requested file instead of restoring the last one", async () => {
    const ports = createFakePorts({ "/p/last.md": "last", "/etc/asked.lua": "one\ntwo" });
    ports.storageData.set(PROJECT_KEY, storedSession("/p", "/p/last.md"));
    const content = createFakeContent();
    const doc = bindDocument(content, ports, { restore: false });
    await settle();
    expect(doc.path()).toBeNull();
    await doc.openFile("/etc/asked.lua");
    expect(doc.path()).toBe("/etc/asked.lua");
    expect(content.getText()).toBe("one\ntwo");
  });

  it("keeps carets and recent files that another window stored meanwhile", async () => {
    const h = await harness({ "/p/a.md": "aaaa", "/p/b.md": "bbbb" });
    await openFile(h, "/p/a.md");
    const recents = "justpaper.recentFiles";
    h.ports.storageData.set(recents, JSON.stringify(["/p/b.md", "/p/a.md"]));
    h.ports.storageData.set(
      PROJECT_KEY,
      JSON.stringify({ root: null, lastFile: "/p/b.md", carets: { "/p/b.md": 3 }, typstMain: null }),
    );
    h.doc.reloadRecents();
    expect(h.doc.recents()).toEqual(["/p/b.md", "/p/a.md"]);
    await h.doc.openRecent("/p/b.md");
    expect(h.content.getCaretOffset()).toBe(3);
  });

  it("reports unsaved text and the save that follows", async () => {
    const h = await harness({ "/p/a.md": "v1" });
    await openFile(h, "/p/a.md");
    const states: boolean[] = [];
    h.doc.onStateChange(() => states.push(h.doc.isDirty()));
    h.content.type("v2");
    expect(h.doc.isDirty()).toBe(true);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
    expect(states).toEqual([false]);
  });
});
