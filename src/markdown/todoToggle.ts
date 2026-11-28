import type { Block } from "./parse";

export type TodoToggle = {
  from: number;
  to: number;
  insert: string;
};

/**
 * Change that flips the task box on the line `[lineFrom, lineTo]`, if a
 * parsed GFM task (`- [ ]` / `- [x]`, nested or not) has its box there.
 */
export function todoToggleOnLine(
  blocks: readonly Block[],
  lineFrom: number,
  lineTo: number,
): TodoToggle | undefined {
  const todo = blocks.find(
    (block) =>
      block.kind === "todo" &&
      block.box.from >= lineFrom &&
      block.box.from <= lineTo,
  );
  if (todo?.kind !== "todo") {
    return undefined;
  }
  return {
    from: todo.box.from + 1,
    to: todo.box.from + 2,
    insert: todo.checked ? " " : "x",
  };
}

/**
 * True for a primary-button click that is not a macOS ctrl-click (which opens
 * the context menu).
 */
export function isPrimaryClick(
  event: Pick<MouseEvent, "button" | "ctrlKey">,
  mac: boolean = isMacPlatform(),
): boolean {
  return event.button === 0 && !(mac && event.ctrlKey);
}

function isMacPlatform(): boolean {
  return typeof navigator !== "undefined" && /Mac/i.test(navigator.userAgent);
}

/**
 * Flips the task box at `pos` (`[` of `[ ]` / `[x]`, or a position inside it).
 */
export function toggleTodoCheck(
  source: string,
  pos: number,
): TodoToggle | undefined {
  for (const start of [pos, pos - 1, pos - 2]) {
    if (start < 0) {
      continue;
    }
    const box = source.slice(start, start + 3);
    if (box === "[ ]") {
      return { from: start + 1, to: start + 2, insert: "x" };
    }
    if (box === "[x]" || box === "[X]") {
      return { from: start + 1, to: start + 2, insert: " " };
    }
  }
  return undefined;
}
