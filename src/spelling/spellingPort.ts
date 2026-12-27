import { invoke } from "@tauri-apps/api/core";
import { popUpMenu, type MenuPoint } from "../menu/popUpMenu";
import type { MenuEntry } from "../menu/spec";
import { isTauriRuntime } from "../runtime";

/** A passage the system marks, with positions inside the checked text. */
export type SpellingIssue = {
  kind: "spelling" | "grammar";
  from: number;
  to: number;
  /** What is wrong with the grammar, in the system's words. */
  message: string | null;
  /** Known replacements; only grammar has them right away. */
  corrections: string[];
};

/** The spell checker of the operating system. */
export type SpellingPort = {
  check: (texts: string[]) => Promise<SpellingIssue[][]>;
  /** Suggests words for `from..to`; `text` around it tells the language. */
  guesses: (text: string, from: number, to: number) => Promise<string[]>;
  /** Adds `word` to the user's dictionary for all apps. */
  learn: (word: string) => Promise<void>;
  showMenu: (entries: MenuEntry[], at: MenuPoint) => Promise<void>;
};

const macPort: SpellingPort = {
  check: (texts) => invoke("check_spelling", { texts }),
  guesses: (text, from, to) => invoke("spelling_guesses", { text, from, to }),
  learn: (word) => invoke("learn_spelling", { word }),
  showMenu: popUpMenu,
};

/**
 * The checker of macOS. Other systems have none here: their web view marks
 * issues on its own.
 */
export function createSpellingPort(): SpellingPort | undefined {
  return isTauriRuntime() && /Macintosh/.test(navigator.userAgent) ? macPort : undefined;
}
