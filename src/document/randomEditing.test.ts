import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { harness } from "./harness.testkit";

const FILES = ["/p/a.md", "/p/b.md", "/q/c.md"];
const RUNS = 200;
const STEPS = 12;
const LONGEST_WAIT_MS = 1000;
const LOOK_MS = 1000;
const JUST_SAVED_MS = 4000;
const REPORT_EVERY_MS = 300;
const REPORT_AFTER_MS = 250;

/** Returns a repeatable source of whole numbers below `limit` (mulberry32). */
function createRandom(seed: number): (limit: number) => number {
  let state = seed;
  return (limit) => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) % limit;
  };
}

/**
 * Edits, saves, switches, renames and closes at random on a slow disk, while
 * another program deletes or renames the open file, puts it or another one back
 * or keeps reporting changes, and checks that no text gets lost. The answer whether a
 * file is there may come late or never, which is no excuse. Text given up
 * counts only until the next request, and a file just saved elsewhere is left
 * alone for a while. A rename may be a step short of its new path when the
 * window closes.
 */
async function run(seed: number): Promise<void> {
  const random = createRandom(seed);
  const pause = () => new Promise((resolve) => setTimeout(resolve, random(LONGEST_WAIT_MS)));
  const h = await harness(Object.fromEntries(FILES.map((path) => [path, path])));
  const { fs, dialogs } = h.ports;
  const { readText, writeText, isThere } = fs;
  const { setText } = h.content;
  const onDisk = () => fs.files.get(h.doc.path() ?? "")?.text ?? "";
  /** The new paths of the files that another program renamed, by their old ones. */
  const renamed = new Map<string, string>();
  const deleted = new Map<string, NonNullable<ReturnType<typeof fs.files.get>>>();
  const lost: string[] = [];
  let givenUp: string | undefined;
  /** The deleted file that the user was asked about. */
  let missed: string | null = null;
  let savedAt = -Infinity;
  let target: string | null | undefined;
  const expectCopy = (what: string) => {
    const moved = fs.files.get(renamed.get(h.doc.path() ?? "") ?? "");
    if (![onDisk(), givenUp, moved?.text].includes(h.content.getText())) {
      lost.push(`${what} ${h.content.getText()}`);
    }
  };
  const answer = async () => {
    const choice = (["save", "discard", "cancel"] as const)[random(3)]!;
    givenUp = choice === "discard" ? h.content.getText() : givenUp;
    target = choice === "cancel" || target === h.doc.path() ? undefined : target;
    return choice;
  };
  fs.readText = (path) => readText(path).finally(pause);
  fs.writeText = (path, text, mode) => pause().then(() => {
    missed = null;
    return writeText(path, text, mode);
  });
  fs.isThere = async (path) => {
    const delay = [0, random(LOOK_MS), LOOK_MS + 1 + random(LOOK_MS), Infinity][random(4)]!;
    await new Promise((resolve) => delay < Infinity && setTimeout(resolve, delay));
    return isThere(path);
  };
  dialogs.pickSavePath = async () => {
    savedAt = Date.now();
    return `/p/new-${random(1e9)}.md`;
  };
  dialogs.askSaveChanges = answer;
  dialogs.askSaveMissing = () => {
    missed = h.doc.path();
    return pause().then(answer);
  };
  h.content.setText = (...args) => {
    expectCopy("replaced");
    setText(...args);
  };
  const startRequest = (wanted?: string | null) => {
    target = wanted;
    givenUp = undefined;
  };
  const open = (path: string) => {
    startRequest(fs.files.has(path) ? path : undefined);
    return h.doc.openRecent(path);
  };
  const deleteOpenFile = () => {
    const path = h.doc.path() ?? "";
    const file = fs.files.get(path);
    if (file && Date.now() - savedAt > JUST_SAVED_MS) {
      target = target === path ? undefined : target;
      missed = null;
      deleted.set(path, file);
      fs.files.delete(path);
      fs.emit(path);
    }
  };
  const renameOutside = (step: number) => {
    const path = h.doc.path() ?? "";
    const file = fs.files.get(path);
    if (file) {
      target = target === path ? undefined : target;
      const next = `${path.slice(0, path.lastIndexOf("/"))}/outside ${step}.md`;
      renamed.set(path, next);
      fs.files.delete(path);
      fs.files.set(next, file);
      setTimeout(() => fs.emit(next), REPORT_AFTER_MS);
    }
  };
  const putBack = () => {
    for (const [path, file] of deleted) {
      if (!fs.files.has(path)) {
        const isAnother = missed === path && random(2) === 0;
        fs.files.set(path, isAnother ? { ...file, text: "another" } : file);
        fs.emit(path);
      }
    }
    deleted.clear();
    missed = null;
  };
  const keepReporting = () => {
    const path = h.doc.path() ?? "";
    const reports = setInterval(() => fs.emit(path), REPORT_EVERY_MS);
    setTimeout(() => clearInterval(reports), STEPS * REPORT_EVERY_MS);
  };
  let isClosing = false;
  const close = async () => {
    if (isClosing) {
      return;
    }
    startRequest();
    isClosing = true;
    const isClosed = await h.ports.close();
    await Promise.resolve();
    if (isClosed) {
      expectCopy("closed");
    }
    isClosing = false;
  };
  const rename = async (step: number) => {
    target = undefined;
    await h.doc.rename(`renamed ${step}`);
    target = undefined;
  };
  const save = () => {
    target = h.doc.path() === null ? undefined : target;
    return h.doc.save();
  };
  const steps = [
    (step: number) => h.content.type(`text ${step}`),
    () => open(FILES[random(FILES.length)]!),
    () => (startRequest(null), h.doc.newDocument()),
    () => (startRequest(), h.doc.openRoot(random(2) === 0 ? "/p" : "/q")),
    rename,
    save,
    close,
    deleteOpenFile,
    renameOutside,
    putBack,
    keepReporting,
  ];
  h.doc.addQuitTask(async () => void (await pause()));
  for (let step = 0; step < STEPS; step += 1) {
    void steps[random(steps.length)]!(step);
    await vi.advanceTimersByTimeAsync(random(LONGEST_WAIT_MS));
  }
  await vi.advanceTimersByTimeAsync(60 * LONGEST_WAIT_MS);
  expect(lost, `lost text, seed ${seed}`).toEqual([]);
  if (!h.doc.isDirty() && fs.files.has(h.doc.path() ?? "")) {
    expect(h.content.getText(), `saved text, seed ${seed}`).toBe(onDisk());
  }
  if (target !== undefined) {
    expect(h.doc.path(), `last request, seed ${seed}`).toBe(target);
  }
  h.doc.disconnect();
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("never loses text and ends at the last request, whatever the order", async () => {
  for (let seed = 1; seed <= RUNS; seed += 1) {
    await run(seed);
  }
});
