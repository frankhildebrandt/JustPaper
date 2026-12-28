import type { Assistant } from "./assistant/assistant";
import type { DocumentBinding } from "./document";
import type { PaperEditor } from "./markdown/editor";
import type { WordHelpCommands } from "./menu/writingMenu";
import type { TextPanel } from "./textPanel";
import type { WordHelp } from "./wordHelp/wordHelp";

/** What WebKit and others report for a key that an input method took. */
const INPUT_METHOD_KEY = 229;

/**
 * Closes the panel below the text, whichever helper has it, when another
 * document opens, when reading begins, and on an Escape in the text that
 * nothing else had a use for.
 */
export function closePanelWithText(
  panel: Pick<TextPanel, "isOpen" | "close">,
  editor: Pick<PaperEditor, "contentElement" | "isReading" | "onSurfaceChange">,
  paperDoc: Pick<DocumentBinding, "onDocumentSwitch">,
): void {
  let wasReading = editor.isReading();
  paperDoc.onDocumentSwitch(panel.close);
  editor.onSurfaceChange(() => {
    const isReading = editor.isReading();
    if (isReading && !wasReading) {
      panel.close();
    }
    wasReading = isReading;
  });
  editor.contentElement.addEventListener("keydown", (event) => {
    if (isUnusedEscape(event) && panel.isOpen()) {
      event.preventDefault();
      panel.close();
    }
  });
}

function isUnusedEscape(event: KeyboardEvent): boolean {
  return (
    event.key === "Escape" &&
    !event.defaultPrevented &&
    !event.isComposing &&
    event.keyCode !== INPUT_METHOD_KEY
  );
}

type Helpers = { rhymes: WordHelp; synonyms: WordHelp; assistant: Assistant };

/** The commands that open the panel; they do nothing while the settings cover it. */
export function panelCommands(
  { rhymes, synonyms, assistant }: Helpers,
  isCovered: () => boolean,
): WordHelpCommands & { assistant: Assistant } {
  const unlessCovered = (run: () => void | Promise<void>) => async (): Promise<void> => {
    if (!isCovered()) {
      await run();
    }
  };
  return {
    openRhymes: unlessCovered(rhymes.open),
    openSynonyms: unlessCovered(synonyms.open),
    assistant: {
      ...assistant,
      improve: unlessCovered(assistant.improve),
      continueText: unlessCovered(assistant.continueText),
      rhyme: unlessCovered(assistant.rhyme),
      check: unlessCovered(assistant.check),
      findSources: unlessCovered(assistant.findSources),
      learn: unlessCovered(assistant.learn),
    },
  };
}
