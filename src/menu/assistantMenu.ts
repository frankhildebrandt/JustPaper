import type { Assistant } from "../assistant/assistant";
import { separator, type SubmenuSpec } from "./spec";

/**
 * Describes the editing menu: everything that asks the AI, and only when chosen.
 */
export function assistantMenuSpec(assistant: Assistant, openSettings: () => void): SubmenuSpec {
  return {
    text: "Lektorat",
    entries: [
      { kind: "action", id: "assistant-improve", text: "Stelle verbessern", accelerator: "Shift+CmdOrCtrl+E", run: () => void assistant.improve() },
      { kind: "action", id: "assistant-continue", text: "Fortsetzung vorschlagen", accelerator: "Shift+CmdOrCtrl+Enter", run: () => void assistant.continueText() },
      { kind: "action", id: "assistant-rhyme", text: "In Reime bringen …", run: () => void assistant.rhyme() },
      { kind: "action", id: "assistant-check", text: "Fakten prüfen", accelerator: "Shift+CmdOrCtrl+B", run: () => void assistant.check() },
      { kind: "action", id: "assistant-sources", text: "Quellen suchen", run: () => void assistant.findSources() },
      separator,
      { kind: "action", id: "assistant-learn", text: "Aus diesem Text meinen Stil lernen", run: () => void assistant.learn() },
      { kind: "action", id: "assistant-style", text: "Stilprofil öffnen", run: () => void assistant.openStyle() },
      separator,
      { kind: "action", id: "assistant-setup", text: "KI einrichten …", run: openSettings },
    ],
  };
}
