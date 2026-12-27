import type { DocumentKind } from "../documentKind";
import type { TextChange } from "../markdown/editor";
import type { Source } from "./answers";

const LABEL = /\[\^(\d+)\]/g;

/**
 * Returns the changes that cite `source` right after the offset `at`, in the
 * footnote syntax of the document, or a plain reference where it has none.
 */
export function footnoteChanges(kind: DocumentKind, document: string, at: number, source: Source): TextChange[] {
  switch (kind) {
    case "markdown": {
      const numbers = Array.from(document.matchAll(LABEL), (match) => Number(match[1]));
      const label = `[^${Math.max(0, ...numbers) + 1}]`;
      const gap = document.endsWith("\n") ? (/\[\^\d+\]:.*\n$/.test(document) ? "" : "\n") : "\n\n";
      const title = source.title.replace(/[[\]]/g, "");
      const url = source.url.replace(/[()]/g, encodeURIComponentStrict);
      return [
        { from: at, insert: label },
        { from: document.length, insert: `${gap}${label}: [${title}](${url})\n` },
      ];
    }
    case "typst":
      return [{ from: at, insert: `#footnote[#link(${JSON.stringify(source.url)})[${escapeTypst(source.title)}]]` }];
    default:
      return [{ from: at, insert: ` (${source.title}, ${source.url})` }];
  }
}

function encodeURIComponentStrict(character: string): string {
  return `%${character.charCodeAt(0).toString(16)}`;
}

function escapeTypst(text: string): string {
  return text.replace(/[\\[\]#$*_`<>@]/g, "\\$&");
}
