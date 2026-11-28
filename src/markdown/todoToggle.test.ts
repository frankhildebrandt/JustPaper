import { describe, expect, it } from "vitest";
import { parseMarkdown } from "./parse";
import {
  isPrimaryClick,
  todoToggleOnLine,
  toggleTodoCheck,
} from "./todoToggle";

describe("todoToggleOnLine", () => {
  it("checks an open task on the caret line", () => {
    const source = "intro\n- [ ] buy milk";
    expect(todoToggleOnLine(parseMarkdown(source), 6, source.length)).toEqual({
      from: 9,
      to: 10,
      insert: "x",
    });
  });

  it("unchecks a done task", () => {
    expect(todoToggleOnLine(parseMarkdown("* [X] done"), 0, 10)).toEqual({
      from: 3,
      to: 4,
      insert: " ",
    });
  });

  it("toggles a nested task on its own line", () => {
    const source = "- a\n  - [ ] sub";
    expect(todoToggleOnLine(parseMarkdown(source), 4, source.length)).toEqual({
      from: 9,
      to: 10,
      insert: "x",
    });
  });

  it("ignores lines that are not tasks", () => {
    expect(todoToggleOnLine(parseMarkdown("plain [ ] text"), 0, 14)).toBeUndefined();
  });
});

describe("isPrimaryClick", () => {
  const click = (button: number, ctrlKey = false) => ({ button, ctrlKey });

  it("accepts a plain primary click", () => {
    expect(isPrimaryClick(click(0), true)).toBe(true);
    expect(isPrimaryClick(click(0), false)).toBe(true);
  });

  it("rejects secondary and middle buttons", () => {
    expect(isPrimaryClick(click(2), false)).toBe(false);
    expect(isPrimaryClick(click(1), false)).toBe(false);
  });

  it("rejects ctrl-click on macOS, which opens the context menu", () => {
    expect(isPrimaryClick(click(0, true), true)).toBe(false);
    expect(isPrimaryClick(click(0, true), false)).toBe(true);
  });
});

describe("toggleTodoCheck", () => {
  it("checks an open box and unchecks a done box", () => {
    expect(toggleTodoCheck("- [ ] milk", 2)).toEqual({
      from: 3,
      to: 4,
      insert: "x",
    });
    expect(toggleTodoCheck("- [x] milk", 2)).toEqual({
      from: 3,
      to: 4,
      insert: " ",
    });
    expect(toggleTodoCheck("- [ ] milk", 4)?.insert).toBe("x");
  });

  it("returns undefined when the range is not a task box", () => {
    expect(toggleTodoCheck("- milk", 0)).toBeUndefined();
  });
});
