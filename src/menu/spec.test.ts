import { expect, it, vi } from "vitest";
import { runEntry, separator, type SubmenuSpec } from "./spec";

it("runs the entry with the chosen id and ignores ids that are gone", () => {
  const save = vi.fn();
  const toggle = vi.fn();
  const submenus: SubmenuSpec[] = [
    { text: "Datei", entries: [separator, { kind: "action", id: "save", text: "Speichern", run: save }] },
    { text: "Darstellung", entries: [{ kind: "check", id: "status", text: "Status", checked: true, run: toggle }] },
  ];
  runEntry(submenus, "status");
  runEntry(submenus, "file-recent:/gone.md");
  expect(toggle).toHaveBeenCalledOnce();
  expect(save).not.toHaveBeenCalled();
});
