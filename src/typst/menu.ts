import type { TypstFeature } from "./features";

export const TYPST_FEATURE_LABELS: ReadonlyArray<{
  id: TypstFeature;
  text: string;
}> = [
  { id: "heading", text: "Überschrift" },
  { id: "strong", text: "Fett" },
  { id: "em", text: "Kursiv" },
  { id: "inlineCode", text: "Inline-Code" },
  { id: "math", text: "Formel" },
  { id: "link", text: "Link" },
  { id: "label", text: "Label" },
  { id: "ref", text: "Referenz" },
  { id: "list", text: "Liste" },
  { id: "codeblock", text: "Codeblock" },
  { id: "hash", text: "Code-Ausdruck" },
  { id: "comment", text: "Kommentar" },
  { id: "linebreak", text: "Zeilenumbruch" },
  { id: "smartquote", text: "Anführungszeichen" },
  { id: "symbols", text: "Symbole" },
];

export const TYPST_SEPARATOR_BEFORE: TypstFeature = "list";
