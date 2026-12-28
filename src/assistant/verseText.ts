import type { DocumentKind } from "../documentKind";
import { el } from "../dom";
import { rhymeClass, type RhymeFinder } from "../markdown/rhymeColors";
import { readVerse, type Verse } from "../markdown/verse";
import type { RhymeMark } from "../rhymes/stanzaRhymes";

/**
 * Shows a version with the syllables of each line. The colors of its rhymes
 * follow once `find` knows them, and stay away if it fails.
 */
export function verseText(text: string, kind: DocumentKind, find: RhymeFinder): HTMLElement {
  const { stanzas, syllables } = readVerse(text, kind);
  const quote = el("blockquote", { className: "assistant-text" }, linesOf(text, syllables, []));
  void rhymesIn(stanzas, find).then(
    (marks) => quote.replaceChildren(...linesOf(text, syllables, marks)),
    () => undefined,
  );
  return quote;
}

/** Finds the rhymes of all stanzas, placed in the text they come from. */
async function rhymesIn(stanzas: Verse["stanzas"], find: RhymeFinder): Promise<RhymeMark[]> {
  const found = await find(stanzas.map(({ text }) => text));
  return stanzas.flatMap(({ from }, index) =>
    found[index].map((mark) => ({ ...mark, from: from + mark.from, to: from + mark.to })),
  );
}

function linesOf(text: string, syllables: Verse["syllables"], marks: readonly RhymeMark[]): Node[] {
  let next = 0;
  return text.split("\n").flatMap((line) => {
    const from = next;
    next += line.length + 1;
    const words = wordsOf(line, from, marks);
    const count = syllables.get(from);
    return [
      ...(from === 0 ? [] : [document.createTextNode("\n")]),
      ...(count === undefined
        ? words
        : [el("span", { className: "syllable-line", attrs: { "data-syllables": String(count) } }, words)]),
    ];
  });
}

/** The line that starts at `from`, with its rhyming words in color. */
function wordsOf(line: string, from: number, marks: readonly RhymeMark[]): Node[] {
  const nodes: Node[] = [];
  let done = 0;
  const inLine = marks.filter((mark) => mark.from >= from && mark.to <= from + line.length);
  for (const mark of inLine.sort((a, b) => a.from - b.from)) {
    nodes.push(
      document.createTextNode(line.slice(done, mark.from - from)),
      el("span", { className: rhymeClass(mark), text: line.slice(mark.from - from, mark.to - from) }),
    );
    done = mark.to - from;
  }
  return [...nodes, document.createTextNode(line.slice(done))];
}
