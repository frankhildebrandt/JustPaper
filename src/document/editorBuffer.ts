import type { LineEnding } from "../lineEndings";
import type { DocumentContent } from "./types";

type LoadOptions = {
  lineEnding: LineEnding;
  caretLine?: number;
  caretOffset?: number;
};

export type EditorBuffer = {
  content: DocumentContent;
  text: () => string;
  lineEnding: () => LineEnding;
  generation: () => number;
  /** Rises with every change of the text, typed or loaded. */
  revision: () => number;
  isApplying: () => boolean;
  load: (text: string, options: LoadOptions) => void;
  disconnect: () => void;
};

/**
 * Wraps the editor so programmatic loads are distinguishable from typing:
 * `isApplying` is true during `load`, and every load starts a new generation
 * so writes queued for older text no longer update the session.
 */
export function createEditorBuffer(content: DocumentContent): EditorBuffer {
  let applying = false;
  let generation = 0;
  let revision = 0;
  let lineEnding: LineEnding = "\n";
  const disconnect = content.onChange(() => {
    revision += 1;
  });
  return {
    content,
    text: () => content.getText(),
    lineEnding: () => lineEnding,
    generation: () => generation,
    revision: () => revision,
    isApplying: () => applying,
    load: (text, options) => {
      generation += 1;
      revision += 1;
      lineEnding = options.lineEnding;
      applying = true;
      try {
        content.setText(text, options.caretLine, true);
        if (options.caretOffset !== undefined) {
          content.setCaretOffset(Math.min(Math.max(options.caretOffset, 0), text.length));
        }
      } finally {
        applying = false;
      }
    },
    disconnect,
  };
}
