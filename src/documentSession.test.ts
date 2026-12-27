import { expect, it } from "vitest";
import {
  recordSnapshot,
  applyOpenFolder,
  applyOpenTypstDocument,
  applyRename,
  createDocumentSession,
  diskChangeAction,
} from "./documentSession";

it("ignores delayed notifications of our last write while detecting genuine conflicts", () => {
  expect(diskChangeAction("draft", "saved", "saved")).toBe("ignore");
  expect(diskChangeAction("draft", "saved", "draft")).toBe("ignore");
  expect(diskChangeAction("draft", "saved", "other")).toBe("conflict");
  expect(diskChangeAction("saved", "saved", "other")).toBe("reload");
});

it("tracks a renamed Typst main file until the project changes", () => {
  const path = "/vault/main.typ";
  const project = applyOpenTypstDocument(createDocumentSession(), path);
  const renamed = applyRename(
    recordSnapshot(project, path, "book"),
    "/vault/thesis.typ",
  );
  expect(renamed.typstMain).toBe("/vault/thesis.typ");
  expect(renamed.recents).toEqual(["/vault/thesis.typ"]);
  expect(applyOpenFolder(renamed, "/elsewhere")).toMatchObject({
    typstMain: null,
    path: renamed.path,
    lastSaved: "book",
  });
});
