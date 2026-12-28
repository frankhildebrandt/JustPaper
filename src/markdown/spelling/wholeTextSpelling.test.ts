// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { SpellingIssue } from "../../spelling/spellingPort";
import { issue, lateAnswer, mountSpelling, PAUSE_MS, settle, type } from "./spelling.testkit";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("marks an opened text at once and checks each paragraph only once", async () => {
  const { editor, port, marked, view } = mountSpelling("Ein Fexxler.\n\nThis are a Texxt.");
  await settle();
  expect(marked()).toEqual(["Fexxler", "Texxt"]);
  expect(marked("grammar")).toEqual(["are"]);
  editor.setCaretOffset(0);
  type(view, "Nun: ");
  await settle(PAUSE_MS);
  expect(port.check.mock.calls).toEqual([
    [["Ein Fexxler.", "This are a Texxt."]],
    [["Nun: Ein Fexxler."]],
  ]);
  expect(marked()).toEqual(["Fexxler", "Texxt"]);
});

it("leaves the word being typed alone until the writer moves on", async () => {
  const { marked, view } = mountSpelling("Alt: axxt. ");
  await settle();
  view.dispatch({ selection: { anchor: 11 } });
  type(view, "Nexxu");
  await settle(PAUSE_MS);
  expect(marked()).toEqual(["axxt"]);
  type(view, " ");
  await settle(PAUSE_MS);
  expect(marked()).toEqual(["axxt", "Nexxu"]);
});

it("never puts a late answer on a newer text", async () => {
  const { port, marked, view, editor } = mountSpelling("");
  const answer = lateAnswer<SpellingIssue[][]>();
  port.check.mockReturnValueOnce(answer.promise);
  editor.setDocument("Fexxler hier", 1, true);
  await settle();
  view.dispatch({ changes: { from: 0, to: 7, insert: "Gut" } });
  answer.give([[issue("spelling", 0, "Fexxler")]]);
  await settle();
  expect(marked()).toEqual([]);
});

it.each([
  [
    "rede.md",
    "---\ntitle: axxa\n---\n\n> [!bxxb] Titel\n\n`cxxc` <b class=\"dxxd\">Texxt</b> &exxe; <https://fxxf.de>\n" +
      "[Lixxnk](https://gxxg.de) [[hxxh|Alixxas]] [[ixxi]] ![Bixxld](jxxj.png)\n\n```\nkxxk\n```\n\n" +
      "> ```\n> lxxl\n> ```\n>\n> | mxxm |\n> | --- |\n> | nxxn |\n>\n> Zitaxxt\n",
    ["Texxt", "Lixxnk", "Alixxas", "Bixxld", "Zitaxxt"],
  ],
  [
    "rede.typ",
    "#set text(font: \"axxa\")\n= Titexxl\n`bxxb` $cxxc$ @dxxd <exxe> https://fxxf.de // gxxg\n" +
      "#text(fill: hxxh)[Texxt *fexxtt*] danaxxch\n```\nixxi\n```\n" +
      "#if jxxj { kxxk } else { lxxl }\n#for mxxm in nxxn [oxxo]\nZeixxle\n" +
      "#if(true)[pxxp] else [qxxq]\n#show rxxr: it => [sxxs]\n#text(red)[Wexxrt #if(true)[txxt] uxxu]\n",
    ["Titexxl", "Texxt", "fexxtt", "danaxxch", "Zeixxle", "Wexxrt"],
  ],
  ["liste.txt", "`axxa` [[bxxb|Alixxas]] [[cxxc]]", ["axxa", "Alixxas"]],
  ["main.lua", "-- axxa", []],
])("marks only the prose of %s", async (path, document, expected) => {
  const { marked, editor } = mountSpelling(document, path);
  await settle();
  expect(marked()).toEqual(expected);
  editor.setFormatted(false);
  await settle();
  expect(marked()).toEqual(expected);
});

it("marks nothing while reading or when switched off", async () => {
  const { editor, marked, view } = mountSpelling("Fexxler");
  await settle();
  editor.setReading(true);
  expect(marked()).toEqual([]);
  editor.setReading(false);
  expect(marked()).toEqual(["Fexxler"]);
  editor.setSpelling(false);
  expect(marked()).toEqual([]);
  expect(view.contentDOM.classList.contains("marks-own-spelling")).toBe(false);
});

it("drops a grammar mark once its paragraph changes and keeps spelling marks of untouched words", async () => {
  const { marked, view } = mountSpelling("This are a Texxt");
  await settle();
  view.dispatch({ changes: { from: 10, insert: " very" } });
  expect(marked("grammar")).toEqual([]);
  expect(marked()).toEqual(["Texxt"]);
  view.dispatch({ changes: { from: view.state.doc.length, insert: "e" } });
  expect(marked()).toEqual([]);
});

it("keeps the mark of a word that the writer types in front of", async () => {
  const { marked, view } = mountSpelling("Ein Texxt");
  await settle();
  view.dispatch({ selection: { anchor: 4 } });
  type(view, "neuer ");
  expect(marked()).toEqual(["Texxt"]);
  await settle(PAUSE_MS);
  expect(marked()).toEqual(["Texxt"]);
});

it("keeps the text out of every element that draws a line", async () => {
  const { editor, marked, parent, view } = mountSpelling(
    "- [x] Ein Fexxler ist halt erledigt.\n\nEin [Fexxler halt](https://example.com) wie der Fexxler.\n\n" +
      "This are a test.\n\nTexxt",
  );
  editor.setWritingAid("fillerWords", true);
  editor.setWritingAid("repeatedWords", true);
  await settle();
  expect(marked()).toEqual(["Fexxler", "Fexxler", "Fexxler", "Texxt"]);
  expect(marked("grammar")).toEqual(["are"]);
  for (const line of [".is-spelling", ".is-grammar", ".style-filler", ".style-repeated", ".md-link", ".md-todo-done"]) {
    const holders = Array.from(parent.querySelectorAll(line));
    const nodes = holders.flatMap(({ childNodes }) => Array.from(childNodes));
    expect(nodes, line).not.toEqual([]);
    expect(nodes.filter(({ nodeType }) => nodeType === Node.TEXT_NODE), line).toEqual([]);
  }
  editor.setSpelling(false);
  expect(view.contentDOM.querySelector(".innermost-text")).toBeNull();
});
