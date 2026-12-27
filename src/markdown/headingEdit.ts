import type { Block as TypstBlock } from "../typst/parse";
import type { Block } from "./ast";
import type { TextEdit } from "./languageBackend";

/** A closed fence can include the newline immediately before an empty line. */
function blockAt(source: string, blocks: readonly (Block | TypstBlock)[], pos: number) {
  return blocks.find((block) => {
    if (pos < block.from || pos > block.to) return false;
    if (pos < block.to || source[pos - 1] !== "\n") return true;
    return block.kind === "codeblock" && !block.close;
  });
}

/** Start a heading or raise its level without adding another space. */
export function addHeadingMark(
  source: string,
  blocks: readonly (Block | TypstBlock)[],
  pos: number,
  mark: "#" | "=",
): TextEdit | undefined {
  const block = blockAt(source, blocks, pos);
  if (block?.kind === "heading") {
    if (pos > block.atxTo + 1 || block.level === 6) return undefined;
    return { from: block.atxFrom, to: block.atxFrom, insert: mark, caret: pos + 1 };
  }

  if (block) {
    if (block.kind !== "paragraph" || pos !== block.from) return undefined;
  } else {
    const emptyLine =
      (pos === 0 || source[pos - 1] === "\n") &&
      (pos === source.length || source[pos] === "\n");
    if (!emptyLine || (mark === "=" && source.length > 0)) return undefined;
  }
  return { from: pos, to: pos, insert: mark + " ", caret: pos + 2 };
}

/** Backspace before a visible Markdown hash is a normal line join. */
export function removeHeadingMark(
  blocks: readonly (Block | TypstBlock)[],
  pos: number,
  mark: "#" | "=",
): TextEdit | undefined {
  const block = blocks.find(
    (b) => b.kind === "heading" && pos >= b.from && pos <= b.atxTo + 1,
  );
  if (block?.kind !== "heading" || (mark === "#" && pos === block.from)) return undefined;
  if (block.level === 1) {
    return { from: block.from, to: block.atxTo + 1, insert: "", caret: block.from };
  }
  return {
    from: block.atxFrom,
    to: block.atxFrom + 1,
    insert: "",
    caret: Math.max(block.from, pos - 1),
  };
}
