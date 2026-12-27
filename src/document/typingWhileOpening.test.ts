import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ATOMIC_TEMP_SUFFIX } from "./atomicWrite";
import { AUTOSAVE_MS, harness, openFile, settle, type Harness } from "./harness.testkit";

const A = "/p/a.md";
const B = "/p/b.typ";
const C = "/p/c.md";

const WAYS: Record<string, (h: Harness) => Promise<void>> = {
  recent: (h) => h.doc.openRecent(B),
  dialog: (h) => openFile(h, B),
  typst: (h) => {
    h.ports.dialogs.nextPick = B;
    return h.doc.openTypstDocument();
  },
};

const diskText = (h: Harness, path: string): string | undefined => h.ports.fs.files.get(path)?.text;

/** Opens A, or stays untitled, in a folder that also holds B and C. */
async function start(open?: string): Promise<Harness> {
  const h = await harness({ [A]: "a", [B]: "b", [C]: "c" });
  if (open !== undefined) {
    await openFile(h, open);
  }
  return h;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe.each(Object.keys(WAYS))("opening a file (%s)", (way) => {
  const open = (h: Harness): Promise<void> => WAYS[way]!(h);

  it("saves text typed while the file is being read", async () => {
    const h = await start(A);
    const slowRead = h.ports.fs.gateRead(B);
    const opening = open(h);
    await settle();
    h.content.type("a and more");
    slowRead.release();
    await opening;
    expect(diskText(h, A)).toBe("a and more");
    expect(h.doc.path()).toBe(B);
    expect(h.content.getText()).toBe("b");
  });

  it("asks about untitled text typed while the file is being read", async () => {
    const h = await start();
    h.ports.dialogs.saveChoice = "cancel";
    const slowRead = h.ports.fs.gateRead(B);
    const opening = open(h);
    await settle();
    h.content.type("draft");
    slowRead.release();
    await opening;
    expect(h.doc.path()).toBeNull();
    expect(h.doc.typstMain()).toBeNull();
    expect(h.content.getText()).toBe("draft");
  });
});

it("saves text typed while the file dialog is open", async () => {
  const h = await start(A);
  h.ports.dialogs.pickFile = async () => {
    h.content.type("a and more");
    return B;
  };
  await h.doc.open();
  expect(diskText(h, A)).toBe("a and more");
  expect(h.doc.path()).toBe(B);
});

it("asks again only about text typed after the user gave up the earlier text", async () => {
  const h = await start();
  h.content.type("draft");
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue("discard");
  const slowRead = h.ports.fs.gateRead(B);
  const opening = h.doc.openRecent(B);
  await settle();
  h.content.type("draft and more");
  slowRead.release();
  await opening;
  expect(ask).toHaveBeenCalledTimes(2);
  await h.doc.newDocument();
  h.content.type("another draft");
  await h.doc.openRecent(C);
  expect(ask).toHaveBeenCalledTimes(3);
  expect(h.doc.path()).toBe(C);
});

it("shows the file as it is after a long question", async () => {
  const h = await start();
  h.content.type("draft");
  h.ports.dialogs.askSaveChanges = async () => {
    h.ports.fs.files.get(B)!.text = "b changed";
    return "discard";
  };
  await h.doc.openRecent(B);
  expect(h.content.getText()).toBe("b changed");
});

it("lands text changed back while its autosave is still being written", async () => {
  const h = await start(A);
  const slowRead = h.ports.fs.gateRead(B);
  const opening = h.doc.openRecent(B);
  await settle();
  const gate = h.ports.fs.gate(`${A}${ATOMIC_TEMP_SUFFIX}`);
  h.content.type("a and more");
  await vi.advanceTimersByTimeAsync(AUTOSAVE_MS);
  h.content.type("a");
  slowRead.release();
  await settle();
  gate.release();
  await opening;
  await settle();
  expect(diskText(h, A)).toBe("a");
  expect(h.doc.path()).toBe(B);
});

it("changes nothing about the open text when the other file cannot be read", async () => {
  const h = await start();
  h.content.type("draft");
  await h.doc.openRecent("/p/missing.md");
  expect(h.content.getText()).toBe("draft");
  expect(h.doc.path()).toBeNull();
  expect(h.doc.isDirty()).toBe(true);
});

it("ends at the last of two quick switches although its file is read faster", async () => {
  const h = await start(A);
  const slowRead = h.ports.fs.gateRead(B);
  const first = h.doc.openRecent(B);
  await settle();
  await h.doc.openRecent(C);
  slowRead.release();
  await first;
  expect(h.doc.path()).toBe(C);
  expect(h.content.getText()).toBe("c");
});

it("stays with the open file when it is picked again during a slow switch", async () => {
  const h = await start(A);
  const slowRead = h.ports.fs.gateRead(B);
  const first = h.doc.openRecent(B);
  await settle();
  await h.doc.openRecent(A);
  slowRead.release();
  await first;
  expect(h.doc.path()).toBe(A);
});
