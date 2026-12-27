import { expect, it } from "vitest";
import { findSynonyms } from "./thesaurus";

/** What the app offers for a word. The expected words are written out here, apart from the rules that build the lists. */
async function offered(word: string, language: "de" | "en", withCrude: boolean): Promise<string[]> {
  const entries = await findSynonyms(word, language, withCrude);
  return entries.flatMap(({ meanings }) => meanings.flatMap(({ terms }) => terms.map(({ text }) => text)));
}

it.each([
  ["de", "geistige Behinderung", ["Blödheit", "Schwachsinn", "Idiotie", "Imbezilität", "Geistesschwäche"]],
  ["de", "geistig behindert", ["blöd", "schwachsinnig", "mental retardiert"]],
  ["de", "lernbehindert", ["minderbegabt", "unverständig"]],
  ["de", "dement", ["verkalkt", "vertrottelt", "altersblöd"]],
  ["de", "Verrückter", ["Geisteskranker", "Schwachsinniger", "Kretin"]],
  ["de", "Nervenklinik", ["Irrenhaus", "Irrenanstalt", "Klapsmühle"]],
  ["de", "Kleinwüchsiger", ["Zwergmensch", "Pygmäe"]],
  ["de", "Gaumenspalte", ["Wolfsrachen"]],
  ["de", "Schwarzer", ["Farbiger", "Schwarzafrikaner", "Neger"]],
  ["de", "Weißer", ["Langnase", "Weißbrot"]],
  ["de", "Muslim", ["Mohammedaner", "Sarazene", "Muselmann"]],
  ["de", "Jude", ["Jidd", "Itzig"]],
  ["de", "Indianerin", ["Squaw"]],
  ["de", "Ureinwohner", ["Eingeborener"]],
  ["de", "Ethnie", ["Rasse"]],
  ["de", "Schokokuss", ["Mohrenkopf"]],
  ["de", "Österreicher", ["Ösi", "Haberer"]],
  ["de", "lesbisch", ["Kampflesbe"]],
  ["de", "unmännlich", ["tuntig", "tuntenhaft"]],
  ["en", "Down syndrome", ["mongolianism", "mongolism"]],
  ["en", "mute", ["deaf-and-dumb person", "deaf-mute", "dumb"]],
  ["en", "Roman Catholic", ["papist", "popish", "romish", "Romanist"]],
  ["en", "Muslim", ["Mohammedan", "Muhammadan"]],
  ["en", "Hindu", ["Hindoo"]],
  ["en", "Inuit", ["Esquimau", "Eskimo"]],
  ["en", "Romany", ["Gipsy", "Gypsy", "Bohemian"]],
  ["en", "Asian", ["Asiatic", "Oriental"]],
  ["en", "Vietnamese", ["Annamite"]],
  ["en", "white", ["Caucasoid", "whitey"]],
  ["en", "gay man", ["shirtlifter", "faggot"]],
  ["en", "lesbian", ["tribade", "dyke"]],
  ["en", "effeminate", ["cissy", "sissy"]],
  ["en", "cleft lip", ["harelip"]],
  ["en", "autistic", ["sick", "ill"]],
  ["en", "schizophrenic", ["insane", "nuts"]],
  ["en", "disabled", ["crippled", "unfit"]],
] as const)("never offers words that put people down, in %s for %s", async (language, word, unwanted) => {
  const words = await offered(word, language, true);
  expect(words.filter((text) => (unwanted as readonly string[]).includes(text))).toEqual([]);
});

it.each([
  ["de", "böse", "hinterfotzig"],
  ["de", "Ferkel", "Dreckschwein"],
  ["de", "Dummkopf", "Kretin"],
  ["de", "Hintern", "Arsch"],
  ["en", "stupidity", "imbecility"],
  ["en", "toilet", "crapper"],
  ["en", "disgusting", "skanky"],
] as const)("offers crude words only if they are wanted, in %s for %s", async (language, word, crude) => {
  expect(await offered(word, language, false)).not.toContain(crude);
  expect(await offered(word, language, true)).toContain(crude);
});

it.each([
  ["de", "Behinderung", "Beeinträchtigung"],
  ["de", "Muslim", "Moslem"],
  ["de", "homosexuell", "queer"],
  ["en", "Down syndrome", "trisomy 21"],
  ["en", "homosexual", "gay"],
] as const)("keeps neutral words, in %s for %s", async (language, word, neutral) => {
  expect(await offered(word, language, false)).toContain(neutral);
});
