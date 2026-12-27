import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { harness } from "./harness.testkit";

const FILES = ["/p/a.md", "/p/b.md", "/q/c.md"];
const RUNS = 200;
const STEPS = 12;
const LONGEST_WAIT_MS = 1000;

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

/** Edits and switches at random on a slow disk and checks that no text gets lost. */
async function run(seed: number): Promise<void> {
  const random = createRandom(seed);
  const pause = () => new Promise((resolve) => setTimeout(resolve, random(LONGEST_WAIT_MS)));
  const h = await harness(Object.fromEntries(FILES.map((path) => [path, path])));
  const { fs, dialogs } = h.ports;
  const { readText, writeText } = fs;
  const { setText } = h.content;
  const onDisk = () => fs.files.get(h.doc.path() ?? "")?.text ?? "";
  let givenUp: string | undefined;
  let target: string | null | undefined;
  fs.readText = (path) => readText(path).finally(pause);
  fs.writeText = (path, text, mode) => pause().then(() => writeText(path, text, mode));
  dialogs.pickSavePath = async () => `/p/new-${random(1e9)}.md`;
  dialogs.askSaveChanges = async () => {
    const discards = random(2) === 0;
    givenUp = discards ? h.content.getText() : givenUp;
    return discards ? "discard" : "save";
  };
  h.content.setText = (...args) => {
    expect([onDisk(), givenUp], `replaced text, seed ${seed}`).toContain(h.content.getText());
    setText(...args);
  };
  const open = (path: string) => ((target = path), h.doc.openRecent(path));
  const steps = [
    (step: number) => h.content.type(`text ${step}`),
    () => open(FILES[random(FILES.length)]!),
    () => ((target = null), h.doc.newDocument()),
    () => ((target = undefined), h.doc.openRoot(random(2) === 0 ? "/p" : "/q")),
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
