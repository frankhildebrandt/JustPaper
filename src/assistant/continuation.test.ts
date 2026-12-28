import { expect, it } from "vitest";
import { contextAt, continuationChange } from "./continuation";

const around = (source: string) => contextAt(source.replace("|", ""), source.indexOf("|"));

/** Goes on with `text` at the "|"; the new caret is a "|" again. */
function goOn(marked: string, text: string): string {
  const at = marked.indexOf("|");
  const source = marked.replace("|", "");
  const { change, caret } = continuationChange(source, at, text);
  const changed = source.slice(0, change.from) + change.insert + source.slice(change.to);
  return `${changed.slice(0, caret)}|${changed.slice(caret)}`;
}

it("takes a short text whole, with the blanks at the caret", () => {
  expect(around("\nEins.\n\n|\nZwei.\n")).toEqual({ before: "\nEins.\n\n", after: "\nZwei.\n" });
  expect(contextAt("", 0)).toEqual({ before: "", after: "" });
});

it("cuts a long text where a line starts and ends", () => {
  const verse = "Eine Zeile von vielen\n";
  const { before, after } = around(`${verse.repeat(400)}|${verse.repeat(400)}`);
  expect(before.length).toBeGreaterThan(5_900);
  expect(before.length).toBeLessThanOrEqual(6_000);
  expect(before).toMatch(/^(?:Eine Zeile von vielen\n)+$/);
  expect(after.length).toBeGreaterThan(900);
  expect(after.length).toBeLessThanOrEqual(1_000);
  expect(after).toMatch(/^(?:Eine Zeile von vielen\n)+Eine Zeile von vielen$/);
});

it("cuts an overlong line between words instead of losing it", () => {
  const { before, after } = around(`${"Worte ".repeat(2_000)}\nKurz|\n${"Worte ".repeat(2_000)}`);
  expect(before).toMatch(/^(?:Worte )+\nKurz$/);
  expect(before.length).toBeGreaterThan(5_900);
  expect(after).toMatch(/^\n(?:Worte ?)+$/);
  expect(after.length).toBeGreaterThan(900);
});

it("cuts even a text without any blank", () => {
  const { before, after } = around(`${"字".repeat(7_000)}|${"字".repeat(7_000)}`);
  expect([before.length, after.length]).toEqual([6_000, 1_000]);
});

it("cuts between two emojis, not inside of one", () => {
  const { before, after } = around(`${"😀".repeat(4_000)}a|b${"😀".repeat(4_000)}`);
  expect([before, after]).toEqual([`${"😀".repeat(2_999)}a`, `b${"😀".repeat(499)}`]);
});

it.each([
  ["Wir gehen|", "nach vorn.", "Wir gehen nach vorn.|"],
  ["Wir gehen |", " nach vorn.", "Wir gehen nach vorn.|"],
  ["Wir gehen|", ", und zwar jetzt.", "Wir gehen, und zwar jetzt.|"],
  ["Er sagt: „|", "Komm.“", "Er sagt: „Komm.“|"],
  ["Er sagt: „Komm.“|", "Sie geht.", "Er sagt: „Komm.“ Sie geht.|"],
  ["Er kommt.|", "„Geh“, sagt sie.", "Er kommt. „Geh“, sagt sie.|"],
  ["He stops.|", "“Go,” she says.", "He stops. “Go,” she says.|"],
  ["Es sind|", "[Zahl] Menschen.", "Es sind [Zahl] Menschen.|"],
  ["Ein **|", "Anfang**", "Ein **Anfang**|"],
  ["Ein **Anfang**|", "ist gemacht.", "Ein **Anfang** ist gemacht.|"],
  ["Eins.| Drei.", "Zwei.", "Eins. Zwei.| Drei."],
  ["Eins. |Drei.", "Zwei.", "Eins. Zwei.| Drei."],
  ["Er sagt: „Eins.|“ Dann geht er.", "Zwei.", "Er sagt: „Eins. Zwei.|“ Dann geht er."],
  ["#emph[Eins|]", "und zwei", "#emph[Eins und zwei|]"],
])("goes on in the line %j", (marked, text, expected) => {
  expect(goOn(marked, text)).toBe(expected);
});

it.each([
  ["Eins|", "\nzwei", "Eins\nzwei|"],
  ["Eins\n|", "\nzwei", "Eins\nzwei|"],
  ["Eins\n|", "zwei\ndrei", "Eins\nzwei\ndrei|"],
  ["Eins.|", "\n\nZwei.", "Eins.\n\nZwei.|"],
  ["Eins.\n|", "\n\nZwei.", "Eins.\n\nZwei.|"],
  ["Eins.\n\n|", "\nZwei.", "Eins.\n\nZwei.|"],
  ["Eins.\n\n|", "\n\n\nZwei.", "Eins.\n\nZwei.|"],
  ["Eins.|\n", "\n\nZwei.", "Eins.\n\nZwei.|\n"],
  ["  Eins\n|", "\n  zwei", "  Eins\n  zwei|"],
  ["- Eins|", "\n- Zwei", "- Eins\n- Zwei|"],
  ["= Titel|", "\n\nText.", "= Titel\n\nText.|"],
])("starts lines and paragraphs at %j", (marked, text, expected) => {
  expect(goOn(marked, text)).toBe(expected);
});

it.each([
  ["Eins|\ndrei", "\nzwei", "Eins\nzwei|\ndrei"],
  ["Eins\n|drei", "zwei", "Eins\nzwei|\ndrei"],
  ["Eins.\n|\nDrei.", "\n\nZwei.", "Eins.\n\nZwei.|\n\nDrei."],
  ["Eins.\n|\nDrei.", "Zwei.", "Eins.\nZwei.|\n\nDrei."],
  ["Eins.\n\n|Drei.", "Zwei.", "Eins.\n\nZwei.|\n\nDrei."],
  ["Eins.|\n\nDrei.", "\n\nZwei.", "Eins.\n\nZwei.|\n\nDrei."],
])("keeps what follows apart at %j", (marked, text, expected) => {
  expect(goOn(marked, text)).toBe(expected);
});

it.each([
  ["Ich glaube |", ", dass es klappt.", "Ich glaube, dass es klappt.|"],
  ["„Wir gehen |", ".“ Dann war Ruhe.", "„Wir gehen.“ Dann war Ruhe.|"],
  ["Er ging |", "... und kam.", "Er ging ... und kam.|"],
  ["50 |", "% der Leute", "50 % der Leute|"],
])("replaces the blank in front of punctuation at %j", (marked, text, expected) => {
  expect(goOn(marked, text)).toBe(expected);
});

it.each([
  ["Wir gingen|.", "nach Hause.", "Wir gingen nach Hause|."],
  ["Wir gingen|, dann", "nach Hause.", "Wir gingen nach Hause|, dann"],
  ["Halt|!", "an!", "Halt an|!"],
  ["„Wir gingen|“, sagte sie.", "nach Hause.", "„Wir gingen nach Hause|“, sagte sie."],
  ["“We go|,” she said.", "home.", "“We go home|,” she said."],
  ["Er sagt|.", ": „Ich gehe heim.“", "Er sagt: „Ich gehe heim“|."],
  ["Das ist *so|*.", "schön.", "Das ist *so schön|*."],
  ["Wir gingen|...", "nach Hause.", "Wir gingen nach Hause|..."],
])("ends a sentence only once at %j", (marked, text, expected) => {
  expect(goOn(marked, text)).toBe(expected);
});

it.each([
  ["„Kommst|“, fragte sie.", "du?", "„Kommst du?|“, fragte sie."],
  ["Wer|!", "kommt da?", "Wer kommt da?|!"],
  ["Wir gingen|.", "nach Hause ...", "Wir gingen nach Hause ...|."],
  ["Eins.| Drei.", "Zwei.", "Eins. Zwei.| Drei."],
])("keeps the marks that belong side by side at %j", (marked, text, expected) => {
  expect(goOn(marked, text)).toBe(expected);
});

it.each([
  ["Eins.| Drei.", "\n\nZwei.", "Eins.\n\nZwei.|\n\nDrei."],
  ["Eins\n|  drei", "zwei", "Eins\nzwei|\n  drei"],
  ["Eins\n  |", "\n  zwei", "Eins\n  zwei|"],
  ["„Eins.|“", "\n\nZwei.", "„Eins.\n\nZwei.|“"],
])("leaves no stray blank or mark on a new line at %j", (marked, text, expected) => {
  expect(goOn(marked, text)).toBe(expected);
});

it.each([
  ["Er sagt: |", "›Komm.‹", "Er sagt: ›Komm.‹|"],
  ["Er sagt: ›|", "Komm.‹", "Er sagt: ›Komm.‹|"],
  ["‹Wir gehen|› Dann", "heim.", "‹Wir gehen heim.|› Dann"],
])("knows single guillemets at %j", (marked, text, expected) => {
  expect(goOn(marked, text)).toBe(expected);
});

it.each([
  ["Er kam, |", "sah und ging.", "Er kam, sah und ging.|"],
  ["Er ging –|", "und kam nie zurück.", "Er ging – und kam nie zurück.|"],
  ["(siehe |) Dann", "Seite 3", "(siehe Seite 3|) Dann"],
  ["Das ist **|** wichtig.", "sehr", "Das ist **sehr|** wichtig."],
  ["Zeile eins\n\n|\n\nStrophe drei", "\n\nStrophe zwei", "Zeile eins\n\nStrophe zwei|\n\nStrophe drei"],
  ["- Eins\n- |", "Zwei", "- Eins\n- Zwei|"],
  ["Text\n|* Eins", "\n* Null", "Text\n* Null|\n* Eins"],
  ["# |", "Mein Titel", "# Mein Titel|"],
])("reads well at %j", (marked, text, expected) => {
  expect(goOn(marked, text)).toBe(expected);
});
