import type { EditorState } from "@codemirror/state";
import { touches } from "../highlightRange";
import { wikiLinkAt, wikiLinksIn } from "../wikiLink";
import type { LanguageBackend, LinkTarget } from "./languageBackend";
import { wikiTarget } from "./markdownMarkup";
import { docSource } from "./parsedDoc";

const WEB_LINK = /https?:\/\/[^\s"'`<>)\]]+/g;

/** The bare web address around `offset`, looked up on its own line. */
function webLinkAt(state: EditorState, offset: number): LinkTarget | undefined {
  const line = state.doc.lineAt(offset);
  const column = offset - line.from;
  for (const match of line.text.matchAll(WEB_LINK)) {
    if (match.index <= column && column <= match.index + match[0].length) {
      return { kind: "external", href: match[0] };
    }
  }
  return undefined;
}

/**
 * Plain text and source code: nothing is decorated, only links are followed.
 */
export const plainBackend: LanguageBackend = {
  regions: () => [],
  linkAt(state, offset) {
    const wiki = wikiLinkAt(docSource(state.doc), offset);
    return wiki ? { kind: "wiki", target: wiki.target } : webLinkAt(state, offset);
  },
  headings: () => [],
  nonProse: () => [],
  inlineMarkup: ({ doc }, range) =>
    wikiLinksIn(docSource(doc))
      .filter((link) => touches(link, range))
      .map((link) => wikiTarget(doc, link)),
  graphicBlocks: () => [],
  headingKey: "",
  addHeading: () => undefined,
  removeHeading: () => undefined,
  toggleTodo: () => undefined,
};
