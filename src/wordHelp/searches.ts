import type { findRhymes } from "../rhymes/dictionaries";
import type { findStanzaRhymes } from "../rhymes/stanzaRhymes";
import type { findSynonyms } from "../synonyms/thesaurus";

export type Searches = {
  rhymes: typeof findRhymes;
  stanzaRhymes: typeof findStanzaRhymes;
  synonyms: typeof findSynonyms;
};

export type Question = { id: number; name: keyof Searches; args: readonly unknown[] };
export type Answer = { id: number } & ({ found: unknown } | { error: string });

type SearchWorker = Pick<Worker, "addEventListener" | "postMessage" | "terminate">;
type Waiting = { resolve: (found: unknown) => void; reject: (error: Error) => void };

/**
 * Looks words up in a thread of its own, which starts with the first search.
 * Reading a word list takes up to a second, and the writer goes on meanwhile.
 */
export function createSearches(start: () => SearchWorker = startWorker): Searches {
  const waiting = new Map<number, Waiting>();
  let worker: SearchWorker | undefined;
  let questions = 0;

  const settle = ({ data }: MessageEvent<Answer>): void => {
    const asked = waiting.get(data.id);
    waiting.delete(data.id);
    if ("error" in data) {
      asked?.reject(new Error(data.error));
    } else {
      asked?.resolve(data.found);
    }
  };

  /** Gives up on a broken thread, so the next search starts a new one. */
  const giveUp = (): void => {
    worker?.terminate();
    worker = undefined;
    waiting.forEach(({ reject }) => reject(new Error("The word search broke off")));
    waiting.clear();
  };

  const running = (): SearchWorker => {
    if (worker === undefined) {
      worker = start();
      worker.addEventListener("message", settle as EventListener);
      worker.addEventListener("error", giveUp);
    }
    return worker;
  };

  const ask = <T>(name: keyof Searches, args: readonly unknown[]): Promise<T> =>
    new Promise((resolve, reject) => {
      const id = questions++;
      waiting.set(id, { resolve: resolve as Waiting["resolve"], reject });
      running().postMessage({ id, name, args } satisfies Question);
    });

  return {
    rhymes: (...args) => ask("rhymes", args),
    stanzaRhymes: (...args) => ask("stanzaRhymes", args),
    synonyms: (...args) => ask("synonyms", args),
  };
}

function startWorker(): SearchWorker {
  return new Worker(new URL("./searches.worker.ts", import.meta.url), { type: "module" });
}
