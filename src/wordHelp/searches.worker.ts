import { findRhymes } from "../rhymes/dictionaries";
import { findStanzaRhymes } from "../rhymes/stanzaRhymes";
import { findSynonyms } from "../synonyms/thesaurus";
import type { Answer, Question } from "./searches";

const searches = { rhymes: findRhymes, stanzaRhymes: findStanzaRhymes, synonyms: findSynonyms };

self.addEventListener("message", ({ data }: MessageEvent<Question>) => void answer(data));

async function answer({ id, name, args }: Question): Promise<void> {
  const search = searches[name] as (...asked: unknown[]) => Promise<unknown>;
  const reply: Answer = await search(...args).then(
    (found) => ({ id, found }),
    (error) => ({ id, error: String(error) }),
  );
  self.postMessage(reply);
}
