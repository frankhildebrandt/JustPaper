import { expect, it } from "vitest";
import { readClaims, readLesson, readSuggestions } from "./answers";

const source = (url: string) => ({ title: "Quelle", url, quote: "…" });

function claims(sources: object[], found: string[]) {
  const text = JSON.stringify({ claims: [{ claim: "A", verdict: "supported", explanation: "Stimmt.", sources }] });
  return readClaims({ text, found });
}

it("keeps only sources that the search really returned", () => {
  const [claim] = claims(
    [source("https://a.org/x/?utm_source=ai"), source("https://invented.org/x"), source("javascript:alert(1)")],
    ["https://a.org/x#part", "javascript:alert(1)"],
  );
  expect(claim.verdict).toBe("supported");
  expect(claim.sources.map(({ url }) => url)).toEqual(["https://a.org/x/?utm_source=ai"]);
});

it("calls a claim unclear when no source can be verified", () => {
  const [claim] = claims([source("https://a.org/page?id=2")], ["https://a.org/page?id=1"]);
  expect(claim).toMatchObject({ verdict: "unclear", sources: [] });
  expect(claim.explanation).not.toBe("Stimmt.");
});

it("drops suggestions that change nothing", () => {
  const text = JSON.stringify({
    note: "Gut.",
    suggestions: [{ text: " Alt. ", reason: "" }, { text: "", reason: "" }, { text: "Neu.\n", reason: "Kürzer." }],
  });
  expect(readSuggestions({ text, found: [] }, "Alt.").suggestions).toEqual([{ text: "Neu.", reason: "Kürzer." }]);
});

it("takes the text in front for a repetition, even when it ends with a line break", () => {
  const text = JSON.stringify({ note: "", suggestions: [{ text: "Alt.", reason: "" }] });
  expect(readSuggestions({ text, found: [] }, "Alt.\n").suggestions).toEqual([]);
});

it("offers three suggestions at most, not counting the dropped ones", () => {
  const suggestions = ["", "a", "b", "c", "d"].map((text) => ({ text, reason: "" }));
  const answer = { text: JSON.stringify({ note: "", suggestions }), found: [] };
  expect(readSuggestions(answer, "Alt.").suggestions.map(({ text }) => text)).toEqual(["a", "b", "c"]);
});

it("keeps the line breaks a suggestion starts with", () => {
  const text = JSON.stringify({ note: "", suggestions: [{ text: "\r\n\r\nNeu,\r\nweiter.\n", reason: "" }] });
  expect(readSuggestions({ text, found: [] }, "Alt.").suggestions[0].text).toBe("\n\nNeu,\nweiter.");
});

it("refuses an empty style profile", () => {
  expect(() => readLesson({ text: '{"profile":" ","summary":""}', found: [] })).toThrow();
});

it.each(["", "Hier ist die Antwort", '{"note":"Hier', "null", "{}", '{"claims":[{"claim":"A"}]}'])(
  "says in plain words that it cannot read %j",
  (text) => {
    const answer = { text, found: [] };
    const complaint = "Die KI hat unverständlich geantwortet. Versuch es noch einmal.";
    expect(() => readSuggestions(answer, "")).toThrow(complaint);
    expect(() => readClaims(answer)).toThrow(complaint);
    expect(() => readLesson(answer)).toThrow(complaint);
  },
);
