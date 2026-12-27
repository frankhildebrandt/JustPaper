import { expect, it } from "vitest";
import { continueList } from "./listContinuation";

/** Applies the Enter edit at the end of `line`. */
function enter(line: string): string | undefined {
  const edit = continueList(line, line.length);
  return edit && line.slice(0, edit.from) + edit.insert + line.slice(edit.to);
}

it("continues bullets, numbers, open tasks and quotes with the next marker", () => {
  expect(enter("  - milk")).toBe("  - milk\n  - ");
  expect(enter("9. nine")).toBe("9. nine\n10. ");
  expect(enter("- [x] done")).toBe("- [x] done\n- [ ] ");
  expect(enter("> quote")).toBe("> quote\n> ");
});

it("ends the list on an empty item and leaves other lines to the editor", () => {
  expect(enter("- ")).toBe("");
  expect(enter("- [ ] ")).toBe("");
  expect(enter("---")).toBeUndefined();
  expect(enter("plain")).toBeUndefined();
  expect(continueList("- milk", 1)).toBeUndefined();
});
