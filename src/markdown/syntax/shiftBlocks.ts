import type { Block } from "../ast";

/** The only numeric AST field that is not a source offset. */
const NOT_AN_OFFSET = "level";

/**
 * Copies `blocks` with every source offset moved by `delta`. Relies on the
 * AST contract that all numbers are offsets except a heading's `level`.
 */
export function shiftBlocks(blocks: readonly Block[], delta: number): Block[] {
  if (delta === 0) {
    return [...blocks];
  }
  return blocks.map((block) => shifted(block, delta) as Block);
}

/** Deep copy of `value` with offsets moved by `delta`. */
function shifted(value: unknown, delta: number): unknown {
  if (Array.isArray(value)) {
    const copy = new Array<unknown>(value.length);
    for (let index = 0; index < value.length; index += 1) {
      copy[index] = shifted(value[index], delta);
    }
    return copy;
  }
  if (value === null || typeof value !== "object") {
    return value;
  }
  const source = value as Record<string, unknown>;
  const copy: Record<string, unknown> = {};
  for (const key in source) {
    const field = source[key];
    copy[key] =
      typeof field === "number" && key !== NOT_AN_OFFSET
        ? field + delta
        : typeof field === "object"
          ? shifted(field, delta)
          : field;
  }
  return copy;
}
