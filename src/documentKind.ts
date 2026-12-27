import { codeLanguageFor } from "./code/languages";
import { hasFileExtension } from "./filename";
import { extensionOf } from "./projectPath";

/** How the editor treats a document: its syntax, layout, and helpers. */
export type DocumentKind = "markdown" | "typst" | "text" | "code";

const KIND_BY_EXTENSION: Readonly<Record<string, DocumentKind>> = {
  md: "markdown",
  markdown: "markdown",
  typ: "typst",
  txt: "text",
  text: "text",
  log: "text",
  csv: "text",
};

const KIND_LABELS: Record<DocumentKind, string> = {
  markdown: "Markdown",
  typst: "Typst",
  text: "Text",
  code: "Code",
};

/**
 * Derives the document kind from the file name. Untitled documents are
 * Markdown; names without an extension are plain text unless they are known
 * configuration files such as `.zshrc`.
 */
export function documentKind(path: string | null): DocumentKind {
  if (path === null) {
    return "markdown";
  }
  const known = KIND_BY_EXTENSION[extensionOf(path)];
  if (known !== undefined) {
    return known;
  }
  return codeLanguageFor(path) !== undefined || hasFileExtension(path) ? "code" : "text";
}

/**
 * Returns the language name shown to the user, such as "Markdown" or "Lua".
 */
export function documentLabel(path: string | null): string {
  const kind = documentKind(path);
  const language = kind === "code" && path !== null ? codeLanguageFor(path) : undefined;
  return language?.name ?? KIND_LABELS[kind];
}

/**
 * Returns whether a project file belongs in the file search: every note, plain
 * text, or source file in a known language, but no images or archives.
 */
export function isTextFile(path: string): boolean {
  return documentKind(path) !== "code" || codeLanguageFor(path) !== undefined;
}
