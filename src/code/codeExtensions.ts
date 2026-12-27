import {
  bracketMatching,
  HighlightStyle,
  indentOnInput,
  indentUnit,
  StreamLanguage,
  syntaxHighlighting,
} from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { highlightActiveLine, highlightActiveLineGutter, lineNumbers } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { detectIndentUnit } from "./indentUnit";
import { codeLanguageFor } from "./languages";

const codeHighlight = HighlightStyle.define([
  { tag: [tags.keyword, tags.operatorKeyword, tags.modifier, tags.tagName, tags.heading], class: "md-syn-keyword" },
  { tag: [tags.string, tags.special(tags.string), tags.regexp, tags.inserted], class: "md-syn-string" },
  { tag: [tags.comment, tags.meta, tags.deleted], class: "md-syn-comment" },
  { tag: [tags.number, tags.bool, tags.atom, tags.null], class: "md-syn-number" },
  { tag: [tags.propertyName, tags.attributeName, tags.definition(tags.variableName)], class: "md-syn-property" },
]);

/**
 * Editor extensions for a source file: line numbers, bracket matching,
 * indentation in the file's own style, and highlighting for known languages.
 */
export function codeExtensions(path: string, text: string): Extension {
  const language = codeLanguageFor(path);
  return [
    lineNumbers(),
    highlightActiveLine(),
    highlightActiveLineGutter(),
    bracketMatching(),
    indentOnInput(),
    indentUnit.of(detectIndentUnit(text)),
    syntaxHighlighting(codeHighlight),
    language ? StreamLanguage.define(language.parser) : [],
  ];
}
