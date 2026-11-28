import type { HighlightMode } from "./highlightMode";
import type { Choice } from "./menu/spec";
import type { ParserMode } from "./parserMode";
import type { Appearance, FontSize, HighlightColor } from "./settings";
import type { ViewMode } from "./viewMode";

export const VIEW_CHOICES: Choice<ViewMode>[] = [
  { value: "normal", id: "view-normal", text: "Normal" },
  { value: "typewriter", id: "view-typewriter", text: "Schreibmaschine" },
];

export const PARSER_CHOICES: Choice<ParserMode>[] = [
  { value: "plain", id: "parser-plain", text: "Nur Text" },
  { value: "markdownEdit", id: "parser-markdown-edit", text: "Markdown Edit" },
  { value: "markdownView", id: "parser-markdown-view", text: "Markdown View" },
  { value: "typstEdit", id: "parser-typst-edit", text: "Typst Edit" },
  { value: "typstView", id: "parser-typst-view", text: "Typst View" },
];

export const HIGHLIGHT_CHOICES: Choice<HighlightMode>[] = [
  { value: "none", id: "highlight-none", text: "Kein Highlight" },
  { value: "paragraph", id: "highlight-paragraph", text: "Absatz" },
  { value: "sentence", id: "highlight-sentence", text: "Satz" },
  { value: "headline", id: "highlight-headline", text: "Überschrift" },
];

export const FONT_CHOICES: Choice<FontSize>[] = [
  { value: "xs", id: "font-xs", text: "XS" },
  { value: "s", id: "font-s", text: "S" },
  { value: "m", id: "font-m", text: "M" },
  { value: "l", id: "font-l", text: "L" },
  { value: "xl", id: "font-xl", text: "XL" },
];

export const COLOR_CHOICES: Choice<HighlightColor>[] = [
  { value: "blue", id: "color-blue", text: "Blau" },
  { value: "orange", id: "color-orange", text: "Orange" },
  { value: "red", id: "color-red", text: "Rot" },
  { value: "pink", id: "color-pink", text: "Pink" },
  { value: "green", id: "color-green", text: "Grün" },
];

export const APPEARANCE_CHOICES: Choice<Appearance>[] = [
  { value: "light", id: "appearance-light", text: "Hell" },
  { value: "dark", id: "appearance-dark", text: "Dunkel" },
];
