import { expect, it } from "vitest";
import { findStanzaRhymes } from "./stanzaRhymes";

/** Writes the number of its group behind each rhyming word, and "~" if it rhymes roughly. */
async function marked(stanza: string): Promise<string> {
  const [marks] = await findStanzaRhymes([stanza]);
  return [...marks]
    .sort((a, b) => b.to - a.to)
    .reduce((text, { to, group, isRough }) => `${text.slice(0, to)}/${group}${isRough ? "~" : ""}${text.slice(to)}`, stanza);
}

it.each([
  ["couplets", "de", `Am Fenster steht ein Glas mit Wein/0
Der Mond wirft blasses Licht hinein/0
Ich höre, wie die Uhr sich dreht/1
Und frage, wer jetzt noch versteht/1`],
  ["alternate rhymes", "de", `Wir liefen barfuß durch die Felder/0
Der Sommer roch nach warmem Heu/1
Im Rücken standen dunkle Wälder/0
Und alles, was wir sahen, war neu/1`],
  ["enclosed rhymes, numbered as they come together", "de", `Ich trag den Koffer durch die Stadt/1
Die Straßen glänzen noch vom Regen/0
Ein Fremder kommt mir still entgegen/0
Der keinen Schirm und Eile hat/1`],
  ["rough rhymes", "de", `Du schenkst mir eine kleine Freude/0~
Der Wind zieht über jede Weide/0~`],
  ["rhymes inside of the lines", "de", `Ich roll durch die Nacht/0, hab die Zweifel verlacht/0
Der Regen fällt leise, der Beat hat gekracht/0
Mein Herz auf der Bank/1, doch der Kopf ist nicht krank/1
Ich schreib meine Zeilen im Keller am Schrank/1`],
  ["vowel rhymes, but only at the end of a line", "de", `Zu viel Rauch in der Lunge/0, zu viel Staub auf der Straße/1~
Jeder Traum auf der Zunge/0, jeder Satz eine Phrase/1~
Und ich zähl keine Münzen, ich zähl nur die Tage/1~`],
  ["rhymes over several syllables", "de", `Kalte Nacht, die Lichter sind aus im Treppenhaus/0
Neue Stadt, ich schreibe an meinem Lebenslauf/0`],
  ["a repeated word along with its rhyme", "de", `Ich will nach Haus/0, nur nach Haus/0
Alle Lichter gehen aus/0`],
  ["English words in German lines", "de", `Ich hab den Flow/0, du stehst nur in der Show/0
Mein Handy bleibt aus und mein Kopf ist im Game/1
Ich brauche kein Blitzlicht, ich brauch keinen Fame/1`],
  ["slang that nobody listed", "de", `Ich will mir hier ein Haus bau'n/0
Und nicht mehr aus dem Fenster schau'n/0`],
  ["English rhymes", "en", `I walk alone beneath the neon light/0
The city hums and will not sleep tonight/0
I wrote your name/1 on every broken wall/2
But no one came/1 and no one heard me call/2`],
])("finds %s (%s)", async (_, __, expected) => {
  expect(await marked(expected.replace(/\/\d~?/g, ""))).toBe(expected);
});

it.each([
  ["without any rhyme", "Morgens koche ich Kaffee\nDie Zeitung liegt noch im Flur\nDraußen bellt irgendein Hund"],
  ["that only repeats a word", "Ich will nach Haus\nIch will nach Haus\nIn mein altes Rathaus"],
  ["without any word", "…\n– –"],
])("marks nothing in a stanza %s", async (_, stanza) => {
  expect(await findStanzaRhymes([stanza])).toEqual([[]]);
});

it("does not pass a rhyme on from word to word", async () => {
  const stanza = "Das ist die Freude\nDort auf der Weide\nAuf jener Seite";
  expect(await marked(stanza)).toBe("Das ist die Freude/0~\nDort auf der Weide/0~\nAuf jener Seite");
});

it("keeps the numbers of the groups when a line is added", async () => {
  const stanza = "Ein stiller Garten\nEin roter Stein\nEin Glas mit Wein";
  expect(await marked(stanza)).toBe("Ein stiller Garten\nEin roter Stein/0\nEin Glas mit Wein/0");
  expect(await marked(`${stanza}\nDie Leute warten`)).toBe(
    "Ein stiller Garten/1\nEin roter Stein/0\nEin Glas mit Wein/0\nDie Leute warten/1",
  );
});
