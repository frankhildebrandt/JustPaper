import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { harness } from "./harness.testkit";

const FILES = ["/p/a.md", "/p/b.md", "/q/c.md"];
const RUNS = 200;
const STEPS = 12;
const LONGEST_WAIT_MS = 1000;
const WATCH_DELAY_MS = 200;
const ANSWER_MS = 1000;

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
 * Edits and switches at random on a slow disk, while another program deletes
 * the open file and puts it back, and checks that no text gets lost. A question
 * about a foreign text may end the request that led to it. The answer whether the
 * file is there may take too long or never come; only a deletion the app has
 * seen nothing of may then go unnoticed.
 */
async function run(seed: number): Promise<void> {
  const random = createRandom(seed);
  const pause = () => new Promise((resolve) => setTimeout(resolve, random(LONGEST_WAIT_MS)));
  const h = await harness(Object.fromEntries(FILES.map((path) => [path, path])));
  const { fs, dialogs } = h.ports;
  const { readText, writeText, isMissing, watch } = fs;
  const { setText } = h.content;
  const onDisk = () => fs.files.get(h.doc.path() ?? "")?.text ?? "";
  const deleted = new Map<string, NonNullable<ReturnType<typeof fs.files.get>>>();
  let givenUp: string | undefined;
  const overwritten: string[] = [];
  const seenMissing = new Set<string>();
  let isSilent = false;
  let target: string | null | undefined;
  const see = (path: string, missing: boolean) => void (missing ? seenMissing.add(path) : seenMissing.delete(path));
  fs.readText = (path) =>
    readText(path)
      .finally(pause)
      .then(
        (text) => (see(path, false), text),
        (error) => {
          see(path, true);
          throw error;
        },
      );
  fs.isMissing = async (path) => {
    const delay = [0, random(ANSWER_MS), ANSWER_MS + 1 + random(ANSWER_MS), Infinity][random(4)]!;
    setTimeout(() => (isSilent = delay > ANSWER_MS), Math.min(delay, ANSWER_MS));
    await new Promise((resolve) => delay < Infinity && setTimeout(resolve, delay));
    const missing = await isMissing(path);
    if (delay < ANSWER_MS) {
      see(path, missing);
    }
    return missing;
  };
  fs.writeText = (path, text, mode) => pause().then(() => writeText(path, text, mode));
  /** The tag index reads changed files as well, but tells the document nothing of what it sees. */
  fs.watch = async (path, options, onEvent) => (options.recursive ? () => undefined : watch(path, options, onEvent));
  dialogs.pickSavePath = async () => `/p/new-${random(1e9)}.md`;
  dialogs.askSaveChanges = async () => {
    const discards = random(2) === 0;
    givenUp = discards ? h.content.getText() : givenUp;
    return discards ? "discard" : "save";
  };
  dialogs.askReloadExternalChange = async () => {
    const reloads = random(2) === 0;
    givenUp = reloads ? h.content.getText() : givenUp;
    target = undefined;
    return reloads ? "reload" : "keep";
  };
  /** The text of a file whose deletion the app saw nothing of while the drive gave no answer. */
  const lostUnseen = () => {
    const path = h.doc.path() ?? "";
    return isSilent && !seenMissing.has(path) ? deleted.get(path)?.text : undefined;
  };
  h.content.setText = (...args) => {
    expect([onDisk(), givenUp, ...overwritten, lostUnseen()], `replaced text, seed ${seed}`).toContain(h.content.getText());
    setText(...args);
  };
  const open = (path: string) => {
    target = fs.files.has(path) || h.doc.path() === path ? path : undefined;
    return h.doc.openRecent(path);
  };
  const reportLater = (path: string) => void setTimeout(() => fs.emit(path), WATCH_DELAY_MS);
  const deleteOpenFile = () => {
    const path = h.doc.path() ?? "";
    const file = fs.files.get(path);
    if (file) {
      deleted.set(path, file);
      seenMissing.delete(path);
      fs.files.delete(path);
      reportLater(path);
    }
  };
  const putBack = (step: number) => {
    for (const [path, file] of deleted) {
      if (!fs.files.has(path)) {
        const text = random(2) === 0 ? file.text : `foreign ${step}`;
        overwritten.push(...(text === file.text ? [] : [file.text]));
        fs.files.set(path, { ...file, text });
        reportLater(path);
      }
    }
    deleted.clear();
  };
  const steps = [
    (step: number) => h.content.type(`text ${step}`),
    () => open(FILES[random(FILES.length)]!),
    () => ((target = null), h.doc.newDocument()),
    () => ((target = undefined), h.doc.openRoot(random(2) === 0 ? "/p" : "/q")),
    deleteOpenFile,
    putBack,
  ];
  for (let step = 0; step < STEPS; step += 1) {
    void steps[random(steps.length)]!(step);
    await vi.advanceTimersByTimeAsync(random(LONGEST_WAIT_MS));
  }
  await vi.advanceTimersByTimeAsync(60 * LONGEST_WAIT_MS);
  if (!h.doc.isDirty()) {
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
