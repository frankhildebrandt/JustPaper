import { expect, it } from "vitest";
import { parseRecentFiles, recentFileLabels, rememberRecent } from "./recentFiles";

it("keeps the most recent nine files when restoring and reopening an older entry", () => {
  const paths = Array.from({ length: 12 }, (_, i) => `/${i}.md`);
  const restored = parseRecentFiles(JSON.stringify([null, ...paths]));
  expect(restored).toEqual(paths.slice(0, 9));
  const reopened = rememberRecent(restored, paths[8]);
  expect(reopened).toEqual([paths[8], ...paths.slice(0, 8)]);
  expect(rememberRecent(reopened, "/new.md")).toEqual([
    "/new.md",
    paths[8],
    ...paths.slice(0, 7),
  ]);
});

it("recovers from invalid JSON and a stale storage format", () => {
  expect(parseRecentFiles("not-json")).toEqual([]);
  expect(parseRecentFiles('{"path":"/a.md"}')).toEqual([]);
});

it("labels only duplicate names with their parent folders", () => {
  expect(
    recentFileLabels(["/Projects/notes.md", "C:\\Documents\\notes.md", "/Docs/other.md"]),
  ).toEqual(["notes.md — Projects", "notes.md — Documents", "other.md"]);
});
