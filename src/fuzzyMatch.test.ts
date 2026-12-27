import { expect, it } from "vitest";
import { filterByQuery, fuzzyMatch, fuzzyMatchNotes } from "./fuzzyMatch";

it("ranks filename prefixes, word boundaries and inner matches above folder-only hits", () => {
  const files = ["notes/a.md", "xnotes.md", "my-notes.md", "Notes.md"];
  expect(fuzzyMatch(files, "notes")).toEqual([
    "Notes.md",
    "my-notes.md",
    "xnotes.md",
    "notes/a.md",
  ]);
});

it("requires every search term while allowing partial matches across folders", () => {
  expect(
    fuzzyMatch(["notes/meeting.md", "meeting.md", "notes/todo.md"], "nmtg notes"),
  ).toEqual(["notes/meeting.md"]);
});

it("filters by title and detail without reordering matching commands", () => {
  const commands = [
    { name: "Open File", detail: "Recent" },
    { name: "Open Folder", detail: "Project" },
    { name: "Find", detail: "Recent" },
  ];
  const found = filterByQuery(
    commands,
    "RCNT",
    (command) => `${command.name} ${command.detail}`,
  );
  expect(found).toEqual([commands[0], commands[2]]);
});

it("ranks path hits before tag-only matches and reports only matching tags", () => {
  const notes = [
    { path: "zeta.md", tags: ["note", "inbox"] },
    { path: "a/Note.md", tags: ["Draft", "noted"] },
    { path: "Note.md" },
    { path: "alpha.md", tags: ["Notes"] },
  ];
  expect(fuzzyMatchNotes(notes, "Note")).toEqual([
    { path: "Note.md", matchedTags: [] },
    { path: "a/Note.md", matchedTags: ["noted"] },
    { path: "alpha.md", matchedTags: ["Notes"] },
    { path: "zeta.md", matchedTags: ["note"] },
  ]);
  expect(fuzzyMatchNotes(notes, "#IN")).toEqual([{ path: "zeta.md", matchedTags: ["inbox"] }]);
  expect(fuzzyMatchNotes(notes, "#")).toEqual([]);
});
