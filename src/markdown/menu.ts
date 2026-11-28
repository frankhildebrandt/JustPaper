import type { MarkdownFeature } from "./features";

export const MARKDOWN_FEATURE_LABELS: ReadonlyArray<{
  id: MarkdownFeature;
  text: string;
}> = [
  { id: "heading", text: "Überschrift" },
  { id: "strong", text: "Fett" },
  { id: "em", text: "Kursiv" },
  { id: "inlineCode", text: "Inline-Code" },
  { id: "wiki", text: "Wiki-Link" },
  { id: "table", text: "Tabelle" },
  { id: "blockquote", text: "Zitat" },
  { id: "codeblock", text: "Codeblock" },
  { id: "image", text: "Bild" },
  { id: "externalImage", text: "Externe Bilder" },
  { id: "externalLink", text: "Externer Link" },
  { id: "frontmatter", text: "Frontmatter" },
  { id: "todo", text: "Todos" },
];

export const MARKDOWN_SEPARATOR_BEFORE: MarkdownFeature = "table";
