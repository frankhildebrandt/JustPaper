import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { harness, openFile, settle, type Harness } from "./harness.testkit";

const PATH = "/p/a.md";
const NEXT = "/p/b.md";
const THIRD = "/p/c.md";
const SAVED = "/p/saved.md";
const FOLDER = "/other";
const LONG_MS = 5_000;

type Leave = (h: Harness) => Promise<unknown>;

/** Every way to leave the open text, and the document that is open afterwards. */
const WAYS: [string, Leave, string | null][] = [
  ["another file", (h) => h.doc.openRecent(NEXT), NEXT],
  ["a new document", (h) => h.doc.newDocument(), null],
  ["another folder", (h) => h.doc.openRoot(FOLDER), null],
];
const CLOSING: [string, Leave] = ["closing", (h) => h.ports.close()];
const ALL_WAYS: [string, Leave][] = [...WAYS.map(([what, leave]): [string, Leave] => [what, leave]), CLOSING];

const diskText = (h: Harness, path = PATH): string | undefined => h.ports.fs.files.get(path)?.text;
const questions = (h: Harness): number => h.ports.dialogs.missingAsked.length;
const wait = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
const deleteFile = (h: Harness, path = PATH): boolean => h.ports.fs.files.delete(path);

/** Another program puts a file of its own at the place of the open one. */
async function replaceFile(h: Harness): Promise<void> {
  h.ports.fs.files.set(PATH, { text: "replacement", ino: 99, mode: 0o100644 });
  h.ports.fs.emit(PATH);
  await settle();
}

async function opened(): Promise<Harness> {
  const h = await harness({ [PATH]: "base", [NEXT]: "next", [THIRD]: "third" });
  await openFile(h, PATH);
  h.ports.dialogs.nextPick = SAVED;
  h.ports.dialogs.missingChoice = "cancel";
  h.ports.dialogs.saveChoice = "cancel";
  return h;
}

/** Lets `work` wait for as long as it wants to. */
async function patiently<T>(work: Promise<T>): Promise<T> {
  await wait(LONG_MS);
  return work;
}

/** Answers whether a file is there after `delay`, or never; only for `path` if given. */
function answerAfter(h: Harness, delay: number | "never", path?: string) {
  const { isThere } = h.ports.fs;
  return vi.spyOn(h.ports.fs, "isThere").mockImplementation(async (asked) => {
    if (path === undefined || asked === path) {
      await new Promise((resolve) => delay !== "never" && setTimeout(resolve, delay));
    }
    return isThere(asked);
  });
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("leaving the text of a deleted file", () => {
  it.each(ALL_WAYS)("stays when the user cancels (%s)", async (_what, leave) => {
    const h = await opened();
    deleteFile(h);
    await patiently(leave(h));
    expect(h.ports.dialogs.missingAsked).toEqual(["a.md"]);
    expect([h.doc.path(), h.content.getText(), h.doc.projectRoot()]).toEqual([PATH, "base", null]);
  });

  it.each(WAYS)("goes on without the text when the user says so (%s)", async (_what, leave, path) => {
    const h = await opened();
    h.ports.dialogs.missingChoice = "discard";
    deleteFile(h);
    await patiently(leave(h));
    expect([questions(h), h.doc.path(), diskText(h)]).toEqual([1, path, undefined]);
  });

  it.each(WAYS)("saves the text elsewhere and goes on (%s)", async (_what, leave, path) => {
    const h = await opened();
    h.ports.dialogs.missingChoice = "save";
    const pick = vi.spyOn(h.ports.dialogs, "pickSavePath");
    deleteFile(h);
    await patiently(leave(h));
    expect(pick.mock.calls).toEqual([[PATH]]);
    expect([questions(h), h.doc.path(), diskText(h, SAVED)]).toEqual([1, path, "base"]);
  });

  it.each(["cancel", "discard", "save"] as const)("closes as answered (%s)", async (answer) => {
    const h = await opened();
    h.ports.dialogs.missingChoice = answer;
    deleteFile(h);
    expect(await patiently(h.ports.close())).toBe(answer !== "cancel");
    expect([questions(h), diskText(h, SAVED)]).toEqual([1, answer === "save" ? "base" : undefined]);
  });

  it.each(ALL_WAYS)("stays when no place is chosen after all (%s)", async (_what, leave) => {
    const h = await opened();
    h.ports.dialogs.missingChoice = "save";
    h.ports.dialogs.nextPick = null;
    deleteFile(h);
    await patiently(leave(h));
    expect([questions(h), h.doc.path(), h.content.getText()]).toEqual([1, PATH, "base"]);
  });

  it("asks about a file that is deleted while the next one is read", async () => {
    const h = await opened();
    const reading = h.ports.fs.gateRead(NEXT);
    const opening = h.doc.openRecent(NEXT);
    await settle();
    deleteFile(h);
    await wait(LONG_MS);
    expect(questions(h)).toBe(0);
    reading.release();
    await patiently(opening);
    expect([questions(h), h.doc.path(), h.content.getText()]).toEqual([1, PATH, "base"]);
  });

  it("looks last, once a slow step of the queue is done", async () => {
    const h = await opened();
    const reading = h.ports.fs.gateRead(NEXT);
    void h.doc.openRecent(NEXT);
    await settle();
    const comparing = h.ports.fs.gateRead(PATH);
    h.ports.fs.emit(PATH);
    await settle();
    reading.release();
    await settle();
    deleteFile(h);
    comparing.release();
    await wait(LONG_MS);
    expect([questions(h), h.doc.path(), h.content.getText()]).toEqual([1, PATH, "base"]);
  });

  it("shows the text as it was saved over the file about to be opened", async () => {
    const h = await opened();
    h.ports.dialogs.missingChoice = "save";
    h.ports.dialogs.nextPick = NEXT;
    deleteFile(h);
    await patiently(h.doc.openRecent(NEXT));
    expect([questions(h), h.doc.path(), diskText(h, NEXT), h.content.getText()]).toEqual([1, NEXT, "base", "base"]);
  });

  it("asks again once a conflict was settled by reloading", async () => {
    const h = await opened();
    h.ports.dialogs.conflictChoice = "reload";
    h.content.type("mine");
    h.ports.fs.files.get(PATH)!.text = "theirs";
    h.ports.fs.emit(PATH);
    await wait(LONG_MS);
    expect([h.ports.dialogs.conflictsAsked, h.content.getText()]).toEqual([["a.md"], "theirs"]);
    deleteFile(h);
    await patiently(h.doc.openRecent(NEXT));
    expect([questions(h), h.content.getText()]).toEqual([1, "theirs"]);
  });

  it("asks again when the place chosen earlier is gone too", async () => {
    const h = await opened();
    h.ports.dialogs.missingChoice = "save";
    deleteFile(h);
    expect(await patiently(h.doc.prepareToQuit())).toBe(true);
    deleteFile(h, SAVED);
    h.ports.dialogs.missingChoice = "cancel";
    await patiently(h.doc.newDocument());
    expect(h.ports.dialogs.missingAsked).toEqual(["a.md", "saved.md"]);
    expect(h.content.getText()).toBe("base");
  });

  it("keeps text typed after the user gave up the earlier text", async () => {
    const h = await opened();
    h.ports.dialogs.askSaveMissing = async (name) => {
      h.ports.dialogs.missingAsked.push(name);
      h.content.type("base and more");
      return "discard";
    };
    deleteFile(h);
    await patiently(h.doc.newDocument());
    expect([questions(h), h.doc.path(), diskText(h)]).toEqual([1, null, "base and more"]);
  });
});

it("asks when the system refuses to tell whether the file is there", async () => {
  const h = await opened();
  vi.spyOn(h.ports.fs, "isThere").mockRejectedValue(new Error("Permission denied"));
  await patiently(h.doc.newDocument());
  expect([questions(h), h.doc.path()]).toEqual([1, PATH]);
});

describe.each(["never", 1100] as const)("a drive that answers after %s ms", (delay) => {
  it.each(ALL_WAYS)("leads to one question after a second (%s)", async (_what, leave) => {
    const h = await opened();
    const look = answerAfter(h, delay);
    void leave(h);
    await wait(900);
    expect(questions(h)).toBe(0);
    await wait(200);
    expect(questions(h)).toBe(1);
    await wait(LONG_MS);
    expect([questions(h), look.mock.calls.length, h.doc.path()]).toEqual([1, 1, PATH]);
  });

  it.each(WAYS.flatMap(([what, leave, path]) => (["discard", "save"] as const).map((answer) => [what, answer, leave, path] as const)))(
    "goes on to %s at once after the answer (%s)",
    async (_what, answer, leave, path) => {
      const h = await opened();
      h.ports.dialogs.missingChoice = answer;
      const look = answerAfter(h, delay);
      void leave(h);
      await wait(1000);
      expect([questions(h), look.mock.calls.length, h.doc.path()]).toEqual([1, 1, path]);
      expect(diskText(h, SAVED)).toBe(answer === "save" ? "base" : undefined);
    },
  );

  it("holds up saving elsewhere for a second at most", async () => {
    const h = await opened();
    answerAfter(h, delay);
    void h.doc.newDocument();
    await wait(500);
    void h.doc.saveAs();
    await wait(600);
    expect([h.doc.path(), diskText(h, SAVED)]).toEqual([SAVED, "base"]);
  });
});

describe("a file that is not gone", () => {
  it.each(WAYS)("is left at once without a question (%s)", async (_what, leave, path) => {
    const h = await opened();
    const look = vi.spyOn(h.ports.fs, "isThere");
    await leave(h);
    expect([questions(h), h.doc.path(), look.mock.calls]).toEqual([0, path, [[PATH]]]);
  });

  it.each(ALL_WAYS)("may be away for a moment while another program saves it (%s)", async (_what, leave) => {
    const h = await opened();
    const look = vi.spyOn(h.ports.fs, "isThere");
    const file = h.ports.fs.files.get(PATH)!;
    deleteFile(h);
    const leaving = leave(h);
    await wait(700);
    h.ports.fs.files.set(PATH, file);
    await patiently(leaving);
    expect(questions(h)).toBe(0);
    expect(look.mock.calls.length).toBeGreaterThan(1);
  });

  it.each(ALL_WAYS)("is not missed while it is slowly renamed in the app (%s)", async (_what, leave) => {
    const h = await opened();
    answerAfter(h, 50);
    const { rename } = h.ports.fs;
    h.ports.fs.rename = async (from, to) => {
      await rename(from, to);
      await new Promise((resolve) => setTimeout(resolve, 1300));
    };
    const left = vi.fn();
    void leave(h).then(left);
    await settle();
    void h.doc.rename("renamed");
    await wait(LONG_MS);
    expect([questions(h), left.mock.calls.length]).toEqual([0, 1]);
  });

  it("is left although another program keeps changing it", async () => {
    const h = await opened();
    answerAfter(h, 500);
    const events = setInterval(() => h.ports.fs.emit(PATH), 250);
    void h.doc.openRecent(NEXT);
    await wait(LONG_MS);
    clearInterval(events);
    expect([questions(h), h.doc.path()]).toEqual([0, NEXT]);
  });

  it("is not looked for when it stays open in the new folder", async () => {
    const h = await opened();
    const look = vi.spyOn(h.ports.fs, "isThere");
    deleteFile(h);
    await patiently(h.doc.openRoot("/p"));
    expect([h.doc.projectRoot(), h.doc.path(), look.mock.calls.length]).toEqual(["/p", PATH, 0]);
    await patiently(h.doc.openRoot(FOLDER));
    expect([h.doc.projectRoot(), questions(h)]).toEqual(["/p", 1]);
  });
});

it("asks only once about text given up although it could not be saved", async () => {
  const h = await opened();
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue("discard");
  vi.spyOn(h.ports.fs, "writeText").mockRejectedValue(new Error("Disk full"));
  const look = vi.spyOn(h.ports.fs, "isThere");
  deleteFile(h);
  h.content.type("base and more");
  await patiently(h.doc.newDocument());
  expect([ask.mock.calls.length, questions(h), h.doc.path()]).toEqual([1, 0, null]);
  look.mockClear();
  h.ports.dialogs.nextPick = NEXT;
  await h.doc.open();
  await patiently(h.doc.newDocument());
  expect(look.mock.calls).toEqual([[NEXT]]);
});

it("looks for a file that was saved on the way out, but not for a new place", async () => {
  const h = await opened();
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue("save");
  const write = vi.spyOn(h.ports.fs, "writeText").mockRejectedValueOnce(new Error("Disk full"));
  h.content.type("base and more");
  const reading = h.ports.fs.gateRead(NEXT);
  void h.doc.openRecent(NEXT);
  await settle();
  expect([ask.mock.calls.length, write.mock.calls.length, diskText(h)]).toEqual([1, 2, "base and more"]);
  deleteFile(h);
  reading.release();
  await wait(LONG_MS);
  expect([questions(h), h.doc.path()]).toEqual([1, PATH]);

  h.ports.dialogs.missingChoice = "discard";
  await patiently(h.doc.newDocument());
  h.content.type("draft");
  answerAfter(h, "never");
  await patiently(h.doc.openRecent(NEXT));
  expect([questions(h), h.doc.path(), diskText(h, SAVED)]).toEqual([1, NEXT, "draft"]);
});

it("saves text typed while the file is looked for, without a question", async () => {
  const h = await opened();
  answerAfter(h, "never", PATH);
  void h.doc.openRecent(NEXT);
  await wait(500);
  h.ports.fs.isThere = async () => true;
  h.content.type("base and more");
  await wait(LONG_MS);
  expect([questions(h), diskText(h), h.doc.path()]).toEqual([0, "base and more", NEXT]);
});

it("saves nothing to the file opened by the time a save gets its turn", async () => {
  const h = await opened();
  h.ports.fs.files.get(NEXT)!.text = "one\r\ntwo\n";
  answerAfter(h, 300);
  void h.doc.openRecent(NEXT);
  await wait(100);
  expect(await patiently(h.doc.save())).toBe(true);
  expect([h.doc.path(), h.ports.fs.writes, diskText(h, NEXT)]).toEqual([NEXT, [], "one\r\ntwo\n"]);
});

it("asks nothing about the document that a later request has opened", async () => {
  const h = await opened();
  const reading = h.ports.fs.gateRead(NEXT);
  void h.doc.openRecent(NEXT);
  await settle();
  await h.doc.openRecent(THIRD);
  deleteFile(h, THIRD);
  const look = vi.spyOn(h.ports.fs, "isThere");
  reading.release();
  await wait(LONG_MS);
  expect([h.doc.path(), questions(h), look.mock.calls.length]).toEqual([THIRD, 0, 0]);
  await patiently(h.doc.newDocument());
  expect(h.ports.dialogs.missingAsked).toEqual(["c.md"]);
});

it("gives way to a later request although the file is seen by then", async () => {
  const h = await opened();
  const switched = vi.fn();
  h.doc.onDocumentSwitch(switched);
  answerAfter(h, 300);
  void h.doc.newDocument();
  await wait(100);
  const closing = h.ports.close();
  await wait(100);
  void h.doc.openRecent(NEXT);
  await wait(LONG_MS);
  expect([await closing, switched.mock.calls.length, h.doc.path()]).toEqual([false, 1, NEXT]);
});

it("asks about a text of its own that took the place during the question", async () => {
  const h = await opened();
  h.ports.dialogs.conflictChoice = "reload";
  h.ports.dialogs.askSaveMissing = async (name) => {
    h.ports.dialogs.missingAsked.push(name);
    if (questions(h) > 1) {
      return "cancel";
    }
    await replaceFile(h);
    deleteFile(h);
    return "discard";
  };
  deleteFile(h);
  await patiently(h.doc.newDocument());
  expect([questions(h), h.doc.path(), h.content.getText()]).toEqual([2, PATH, "replacement"]);
});

it("does nothing for an answer to a request that was replaced", async () => {
  const h = await opened();
  let answer = (_choice: "save"): void => undefined;
  h.ports.dialogs.askSaveMissing = () => new Promise((resolve) => (answer = resolve));
  const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges");
  const pick = vi.spyOn(h.ports.dialogs, "pickSavePath");
  deleteFile(h);
  void h.doc.newDocument();
  await wait(LONG_MS);
  await patiently(h.doc.openRecent(NEXT));
  answer("save");
  await wait(LONG_MS);
  expect([ask.mock.calls.length, pick.mock.calls.length, h.doc.path()]).toEqual([1, 0, PATH]);
});

describe("the place chosen for the text of a deleted file", () => {
  it("gets that text although another document is open by then", async () => {
    const h = await opened();
    let pick = (_path: string): void => undefined;
    h.ports.dialogs.pickSavePath = () => new Promise((resolve) => (pick = resolve));
    const file = h.ports.fs.files.get(PATH)!;
    h.ports.dialogs.missingChoice = "save";
    deleteFile(h);
    void h.doc.newDocument();
    await wait(LONG_MS);
    h.ports.fs.files.set(PATH, file);
    h.ports.fs.emit(PATH);
    await h.doc.openRecent(NEXT);
    pick(SAVED);
    await wait(LONG_MS);
    expect([diskText(h, SAVED), h.doc.path(), h.content.getText()]).toEqual(["base", NEXT, "next"]);
  });

  it.each(["question", "place"] as const)("gets that text although the file is back with another (%s)", async (when) => {
    const h = await opened();
    h.ports.dialogs.conflictChoice = "reload";
    h.ports.dialogs.askSaveMissing = async () => {
      await (when === "question" && replaceFile(h));
      return "save";
    };
    h.ports.dialogs.pickSavePath = async () => {
      await (when === "place" && replaceFile(h));
      return SAVED;
    };
    deleteFile(h);
    await patiently(h.doc.newDocument());
    expect([diskText(h, SAVED), diskText(h), h.doc.path()]).toEqual(["base", "replacement", null]);
  });
});

describe("the text of a deleted file after the question", () => {
  const isSaved = (h: Harness): boolean => !h.doc.isDirty() && h.doc.savesItself();

  /** Deletes the file and closes; the question is answered with "cancel" after `meanwhile`. */
  async function staysAfter(meanwhile: (h: Harness) => unknown = () => undefined): Promise<Harness> {
    const h = await opened();
    const ask = h.ports.dialogs.askSaveMissing;
    h.ports.dialogs.askSaveMissing = async (name) => {
      await meanwhile(h);
      return ask(name);
    };
    deleteFile(h);
    expect(await patiently(h.ports.close())).toBe(false);
    return h;
  }

  it("counts as unsaved, but is not written unasked", async () => {
    const h = await staysAfter();
    expect([h.doc.isDirty(), h.doc.savesItself(), h.ports.fs.writes]).toEqual([true, false, []]);
  });

  it("is saved to its old place on the next attempt", async () => {
    const h = await staysAfter();
    h.ports.dialogs.saveChoice = "save";
    expect(await patiently(h.ports.close())).toBe(true);
    expect([questions(h), diskText(h), isSaved(h)]).toEqual([1, "base", true]);
  });

  it("is not replaced unasked by another file that appears during the question", async () => {
    const h = await staysAfter(replaceFile);
    expect(h.ports.dialogs.conflictsAsked).toEqual(["a.md"]);
    expect([h.content.getText(), diskText(h)]).toEqual(["base", "base"]);
  });

  it("stays unsaved when saving it elsewhere fails", async () => {
    const h = await opened();
    h.ports.dialogs.missingChoice = "save";
    vi.spyOn(h.ports.fs, "writeText").mockRejectedValue(new Error("Disk full"));
    deleteFile(h);
    expect(await patiently(h.ports.close())).toBe(false);
    expect([isSaved(h), h.content.getText()]).toEqual([false, "base"]);
  });

  it.each(["base", ""])("counts as saved once its file is back (%j)", async (text) => {
    const h = await opened();
    h.content.type(text);
    await h.doc.save();
    const file = h.ports.fs.files.get(PATH)!;
    deleteFile(h);
    await patiently(h.doc.newDocument());
    expect(isSaved(h)).toBe(false);
    h.ports.fs.files.set(PATH, file);
    h.ports.fs.emit(PATH);
    await wait(LONG_MS);
    expect([isSaved(h), h.ports.dialogs.conflictsAsked]).toEqual([true, []]);
  });
});

describe("the file about to be opened", () => {
  it.each(["discard", "save"] as const)("is read again after the question (%s)", async (answer) => {
    const h = await opened();
    h.ports.dialogs.askSaveMissing = async () => {
      h.ports.fs.files.get(NEXT)!.text = "changed";
      return answer;
    };
    deleteFile(h);
    await patiently(h.doc.openRecent(NEXT));
    expect([h.doc.path(), h.content.getText(), h.doc.isDirty()]).toEqual([NEXT, "changed", false]);
  });

  it("is read again when the text was saved there in another case", async () => {
    const h = await opened();
    h.ports.fs.caseInsensitive = true;
    h.ports.dialogs.nextPick = "/p/B.md";
    const reading = h.ports.fs.gateRead(NEXT);
    void h.doc.openRecent(NEXT);
    await settle();
    await h.doc.saveAs();
    reading.release();
    await wait(LONG_MS);
    expect([h.doc.path(), h.content.getText(), h.doc.isDirty()]).toEqual([NEXT, "base", false]);
  });

  it("asks again when it could not be read after the text was given up", async () => {
    const h = await opened();
    h.ports.dialogs.missingChoice = "discard";
    const ask = h.ports.dialogs.askSaveMissing;
    h.ports.dialogs.askSaveMissing = (name) => {
      deleteFile(h, NEXT);
      return ask(name);
    };
    deleteFile(h);
    await patiently(h.doc.openRecent(NEXT));
    const askAgain = vi.spyOn(h.ports.dialogs, "askSaveChanges");
    await patiently(h.doc.newDocument());
    expect([questions(h), askAgain.mock.calls.length]).toEqual([1, 1]);
    expect([h.doc.path(), h.content.getText()]).toEqual([PATH, "base"]);
  });

  it("needs no second question when the text was just saved there on a silent drive", async () => {
    const h = await opened();
    answerAfter(h, "never");
    h.ports.dialogs.missingChoice = "save";
    h.ports.dialogs.nextPick = NEXT;
    await patiently(h.doc.openRecent(NEXT));
    expect([questions(h), h.doc.path(), h.content.getText()]).toEqual([1, NEXT, "base"]);
  });
});

it.each(ALL_WAYS)("asks once when %s takes the place of a request that is still looking", async (_what, leave) => {
  const h = await opened();
  answerAfter(h, "never");
  void h.doc.openRecent(THIRD);
  await wait(500);
  void leave(h);
  await wait(LONG_MS);
  expect([questions(h), h.doc.path()]).toEqual([1, PATH]);
});

it("asks once when the user closes twice", async () => {
  const h = await opened();
  h.ports.dialogs.missingChoice = "discard";
  deleteFile(h);
  const first = h.ports.close();
  await wait(500);
  const second = h.ports.close();
  expect(await patiently(Promise.all([first, second]))).toEqual([true, true]);
  expect(questions(h)).toBe(1);
});

describe("opening a folder that leaves the document open", () => {
  it("asks nothing about an untitled draft", async () => {
    const h = await harness({});
    h.content.type("draft");
    const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges").mockResolvedValue("cancel");
    await patiently(h.doc.openRoot(FOLDER));
    expect(ask).not.toHaveBeenCalled();
    expect([h.doc.projectRoot(), h.doc.path(), h.content.getText()]).toEqual([FOLDER, null, "draft"]);
  });

  it("asks nothing about text that could not be saved, but asks before it is replaced", async () => {
    const h = await opened();
    const ask = vi.spyOn(h.ports.dialogs, "askSaveChanges");
    vi.spyOn(h.ports.fs, "writeText").mockRejectedValue(new Error("disk full"));
    h.content.type("mine");
    await patiently(h.doc.openRoot("/p"));
    expect(ask).not.toHaveBeenCalled();
    expect([h.doc.projectRoot(), h.doc.path(), h.content.getText()]).toEqual(["/p", PATH, "mine"]);
    await patiently(h.doc.openRoot(FOLDER));
    expect(ask).toHaveBeenCalledOnce();
    expect([h.doc.projectRoot(), h.doc.path(), h.content.getText()]).toEqual(["/p", PATH, "mine"]);
  });
});
