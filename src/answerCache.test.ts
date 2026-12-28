import { expect, it, vi } from "vitest";
import { AnswerCache } from "./answerCache";
import type { SpellingIssue } from "./spelling/spellingPort";

const issue: SpellingIssue = { kind: "spelling", from: 0, to: 4, message: null, corrections: [] };

it("asks for each paragraph once, also while the answer is out", async () => {
  const check = vi.fn(async (texts: string[]) => texts.map(() => [issue]));
  const cache = new AnswerCache(check);
  const first = cache.request(["Eins", "Zwei", "Eins"]);
  expect(cache.get("Eins")).toBeUndefined();
  expect(await cache.request(["Zwei"])).toBe(true);
  expect(cache.get("Zwei")).toEqual([issue]);
  expect(await first).toBe(true);
  await cache.request(["Zwei", "Drei"]);
  expect(check.mock.calls).toEqual([[["Eins", "Zwei"]], [["Drei"]]]);
});

it("asks again after a failure", async () => {
  const check = vi.fn().mockRejectedValueOnce(new Error("gone")).mockResolvedValue([[issue]]);
  const cache = new AnswerCache(check);
  expect(await cache.request(["Eins"])).toBe(false);
  expect(await cache.request(["Eins"])).toBe(true);
  expect(cache.get("Eins")).toEqual([issue]);
});

it("drops answers that were still out when it was cleared", async () => {
  let answer: (issues: SpellingIssue[][]) => void = () => undefined;
  const cache = new AnswerCache<SpellingIssue[]>(() => new Promise((resolve) => (answer = resolve)));
  const request = cache.request(["Eins"]);
  cache.clear();
  answer([[issue]]);
  await request;
  expect(cache.get("Eins")).toBeUndefined();
});

it("forgets the oldest paragraphs of a very long session", async () => {
  const cache = new AnswerCache(async (texts) => texts.map(() => []));
  await cache.request(Array.from({ length: 6000 }, (_, index) => `Absatz ${index}`));
  expect(cache.get("Absatz 0")).toBeUndefined();
  expect(cache.get("Absatz 5999")).toEqual([]);
});
