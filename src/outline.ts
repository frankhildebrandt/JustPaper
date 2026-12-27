import { filterByQuery } from "./fuzzyMatch";
import type { SectionHeading } from "./highlightRange";
import type { PaperEditor } from "./markdown/editor";
import type { PaletteBinding, PaletteItem } from "./palette";
import { countWords } from "./writing/words";
import { wordCountLabel } from "./writing/textSize";

const INDENT = "\u2003";

/**
 * Lists the headings of `text`, indented by level, with the words of each
 * section including its subsections.
 */
export function outlineItems(text: string, headings: readonly SectionHeading[]): PaletteItem[] {
  const top = Math.min(...headings.map(({ level }) => level));
  return headings.map(({ from, level }, index) => {
    const next = headings.slice(index + 1).find((heading) => heading.level <= level);
    const [line] = text.slice(from).split("\n", 1);
    return {
      id: String(from),
      title: INDENT.repeat(level - top) + line.replace(/^[#=]+\s*/, ""),
      detail: wordCountLabel(countWords(text.slice(from + line.length, next?.from))),
    };
  });
}

/** Opens the chapters of the document and jumps to the picked one. */
export function openOutline(
  palette: PaletteBinding,
  editor: Pick<PaperEditor, "getDocument" | "headings" | "setCaretOffset" | "revealCaret">,
): void {
  const items = outlineItems(editor.getDocument(), editor.headings());
  palette.open({
    placeholder: "Kapitel suchen",
    emptyText: "Keine Überschriften im Dokument",
    load: (query) => filterByQuery(items, query, ({ title }) => title),
    onPick: ({ id }) => {
      editor.setCaretOffset(Number(id));
      editor.revealCaret();
    },
  });
}
