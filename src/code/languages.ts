import type { StreamParser } from "@codemirror/language";
import { c, cpp, csharp, java, kotlin } from "@codemirror/legacy-modes/mode/clike";
import { css, sCSS } from "@codemirror/legacy-modes/mode/css";
import { diff } from "@codemirror/legacy-modes/mode/diff";
import { dockerFile } from "@codemirror/legacy-modes/mode/dockerfile";
import { go } from "@codemirror/legacy-modes/mode/go";
import { javascript, json, typescript } from "@codemirror/legacy-modes/mode/javascript";
import { lua } from "@codemirror/legacy-modes/mode/lua";
import { properties } from "@codemirror/legacy-modes/mode/properties";
import { python } from "@codemirror/legacy-modes/mode/python";
import { ruby } from "@codemirror/legacy-modes/mode/ruby";
import { rust } from "@codemirror/legacy-modes/mode/rust";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { standardSQL } from "@codemirror/legacy-modes/mode/sql";
import { swift } from "@codemirror/legacy-modes/mode/swift";
import { toml } from "@codemirror/legacy-modes/mode/toml";
import { html, xml } from "@codemirror/legacy-modes/mode/xml";
import { yaml } from "@codemirror/legacy-modes/mode/yaml";
import { baseName, extensionOf } from "../projectPath";

type CodeLanguage = {
  name: string;
  extensions: readonly string[];
  /** Whole file names for files without a telling extension. */
  fileNames?: readonly string[];
  parser: StreamParser<unknown>;
};

const LANGUAGES: readonly CodeLanguage[] = [
  { name: "Lua", extensions: ["lua"], parser: lua },
  { name: "JSON", extensions: ["json", "jsonc", "webmanifest"], parser: json },
  { name: "TOML", extensions: ["toml"], fileNames: ["Cargo.lock"], parser: toml },
  { name: "YAML", extensions: ["yaml", "yml"], parser: yaml },
  {
    name: "Shell",
    extensions: ["sh", "bash", "zsh", "fish"],
    fileNames: [".zshrc", ".zprofile", ".zshenv", ".bashrc", ".bash_profile", ".profile", "Brewfile"],
    parser: shell,
  },
  { name: "Swift", extensions: ["swift"], parser: swift },
  { name: "Rust", extensions: ["rs"], parser: rust },
  { name: "TypeScript", extensions: ["ts", "tsx", "mts", "cts"], parser: typescript },
  { name: "JavaScript", extensions: ["js", "jsx", "mjs", "cjs"], parser: javascript },
  { name: "Go", extensions: ["go"], parser: go },
  { name: "Python", extensions: ["py"], parser: python },
  { name: "Ruby", extensions: ["rb"], fileNames: ["Gemfile", "Rakefile"], parser: ruby },
  { name: "CSS", extensions: ["css"], parser: css },
  { name: "SCSS", extensions: ["scss"], parser: sCSS },
  { name: "HTML", extensions: ["html", "htm", "vue", "svelte"], parser: html },
  { name: "XML", extensions: ["xml", "svg", "plist"], parser: xml },
  { name: "C", extensions: ["c", "h", "m"], parser: c },
  { name: "C++", extensions: ["cpp", "cc", "hpp", "mm"], parser: cpp },
  { name: "C#", extensions: ["cs"], parser: csharp },
  { name: "Java", extensions: ["java"], parser: java },
  { name: "Kotlin", extensions: ["kt", "kts"], parser: kotlin },
  { name: "SQL", extensions: ["sql"], parser: standardSQL },
  { name: "Diff", extensions: ["diff", "patch"], parser: diff },
  { name: "Dockerfile", extensions: ["dockerfile"], fileNames: ["Dockerfile"], parser: dockerFile },
  {
    name: "Konfiguration",
    extensions: ["ini", "conf", "cfg", "env", "properties"],
    fileNames: [".env", ".gitconfig", ".editorconfig", ".npmrc"],
    parser: properties,
  },
];

/**
 * Returns the highlighted language of a file, judged by its name.
 */
export function codeLanguageFor(path: string): CodeLanguage | undefined {
  const name = baseName(path);
  const extension = extensionOf(path);
  return LANGUAGES.find(
    (language) => language.fileNames?.includes(name) || language.extensions.includes(extension),
  );
}
