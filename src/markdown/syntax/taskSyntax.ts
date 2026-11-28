import type {
  BlockContext,
  LeafBlock,
  LeafBlockParser,
  MarkdownConfig,
} from "@lezer/markdown";

const TASK_HEAD = /^\[[ xX]\](?:[ \t]|$)/;
const BOX_LENGTH = 3;

/**
 * Turns a list item's leading paragraph into a `Task` with a `TaskMarker`.
 */
class TaskParser implements LeafBlockParser {
  /** Tasks never end early; the paragraph rules decide where they stop. */
  nextLine(): boolean {
    return false;
  }

  /** Emits the task node with its box and inline content. */
  finish(cx: BlockContext, leaf: LeafBlock): boolean {
    const boxTo = leaf.start + BOX_LENGTH;
    cx.addLeafElement(
      leaf,
      cx.elt("Task", leaf.start, leaf.start + leaf.content.length, [
        cx.elt("TaskMarker", leaf.start, boxTo),
        ...cx.parser.parseInline(leaf.content.slice(BOX_LENGTH), boxTo),
      ]),
    );
    return true;
  }
}

/**
 * GFM task list items `- [ ]` / `- [x]`. Unlike Lezer's TaskList, an empty
 * box at the end of the line already counts, so a freshly typed `- [ ]`
 * renders as a checkbox.
 */
export const taskSyntax: MarkdownConfig = {
  defineNodes: [{ name: "Task", block: true }, "TaskMarker"],
  parseBlock: [
    {
      name: "TaskList",
      leaf(cx, leaf) {
        const inListItem = cx.parentType().name === "ListItem";
        return inListItem && TASK_HEAD.test(leaf.content)
          ? new TaskParser()
          : null;
      },
    },
  ],
};
