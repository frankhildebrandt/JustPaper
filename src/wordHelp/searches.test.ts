import { expect, it, vi } from "vitest";
import { createSearches, type Answer, type Question } from "./searches";

/** A thread that answers only when told to. */
class FakeWorker extends EventTarget {
  asked: Question[] = [];
  terminate = vi.fn();
  postMessage = (question: Question) => void this.asked.push(question);
  answer = (data: Answer) => void this.dispatchEvent(new MessageEvent("message", { data }));
}

function mount() {
  const workers: FakeWorker[] = [];
  const searches = createSearches(() => {
    workers.push(new FakeWorker());
    return workers.at(-1) as unknown as Worker;
  });
  return { workers, searches };
}

it("starts one thread with the first search and gives each search its own answer", async () => {
  const { workers, searches } = mount();
  expect(workers).toHaveLength(0);
  const rhymes = searches.rhymes(["Nacht"], "de", false);
  const synonyms = searches.synonyms("Haus", "de", true);
  const [worker] = workers;
  expect(worker.asked.map(({ name, args }) => [name, ...args])).toEqual([
    ["rhymes", ["Nacht"], "de", false],
    ["synonyms", "Haus", "de", true],
  ]);
  const [first, second] = worker.asked;
  worker.answer({ id: second.id, found: ["Heim"] });
  worker.answer({ id: first.id, found: "macht" });
  expect(await Promise.all([rhymes, synonyms])).toEqual(["macht", ["Heim"]]);
  expect(workers).toHaveLength(1);
});

it("tells when a search fails", async () => {
  const { workers, searches } = mount();
  const rhymes = searches.rhymes(["Nacht"], "de", false);
  workers[0].answer({ id: workers[0].asked[0].id, error: "no list" });
  await expect(rhymes).rejects.toThrow("no list");
});

it("starts a new thread after the last one broke", async () => {
  const { workers, searches } = mount();
  const lost = searches.rhymes(["Nacht"], "de", false);
  workers[0].dispatchEvent(new Event("error"));
  await expect(lost).rejects.toThrow();
  expect(workers[0].terminate).toHaveBeenCalledOnce();
  void searches.rhymes(["Nacht"], "de", false);
  expect(workers).toHaveLength(2);
});
