import { clampCaretOffset } from "../storedSession";
import type { LineEnding } from "../lineEndings";
import type { DocumentContent } from "./types";

export type LoadOptions = {
  lineEnding: LineEnding;
  caretLine?: number;
  caretOffset?: number;
};

export type EditorBuffer = {
  content: DocumentContent;
  text: () => string;
  lineEnding: () => LineEnding;
  generation: () => number;
  isApplying: () => boolean;
  load: (text: string, options: LoadOptions) => void;
};

/**
 * Wraps the editor so programmatic loads are distinguishable from typing:
 * `isApplying` is true during `load`, and every load starts a new generation
 * so writes queued for older text no longer update the session.
 */
export function createEditorBuffer(content: DocumentContent): EditorBuffer {
  let applying = false;
  let generation = 0;
  let lineEnding: LineEnding = "\n";
  return {
    content,
    text: () => content.getText(),
    lineEnding: () => lineEnding,
    generation: () => generation,
    isApplying: () => applying,
    load: (text, options) => {
      generation += 1;
      lineEnding = options.lineEnding;
      applying = true;
      try {
        content.setText(text, options.caretLine, true);
        if (options.caretOffset !== undefined) {
          content.setCaretOffset(clampCaretOffset(options.caretOffset, text.length));
        }
      } finally {
        applying = false;
      }
    },
  };
}
