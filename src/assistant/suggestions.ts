import type { SourceRange } from "../highlightRange";
import type { PaperEditor } from "../markdown/editor";
import type { FollowedRange } from "../markdown/followedRange";
import type { Suggestions } from "./answers";
import { failureText, type AssistantPort } from "./assistantPort";
import type { AssistantPanel, NoticeOptions } from "./panel";
import { withDecisions, type Decision } from "./styleProfile";

type SuggestionDeps = {
  editor: Pick<PaperEditor, "change">;
  panel: AssistantPanel;
  port: AssistantPort;
  /** Runs `edit` at `place`, or tells the writer why it cannot. */
  editAt: (place: SourceRange | undefined, edit: (from: number, to: number) => void) => boolean;
  interrupt: (notice: NoticeOptions) => void;
};

type ShowSuggestions = (passage: string, place: FollowedRange["place"], result: Suggestions) => void;

/**
 * Offers other versions of a passage. Puts the picked one into the text and
 * notes in the style profile what the writer took or rejected.
 */
export function bindSuggestions({ editor, panel, port, editAt, interrupt }: SuggestionDeps): ShowSuggestions {
  const remember = async (decisions: readonly Decision[]): Promise<void> => {
    try {
      const profile = await port.readStyle();
      await port.writeStyle(withDecisions(profile, decisions), profile);
    } catch (error) {
      interrupt({ title: "Stilprofil", text: `Es konnte nicht gespeichert werden. ${failureText(error)}` });
    }
  };

  return (passage, place, result) => {
    const decision = (accepted: boolean, suggestion: string): Decision => ({ accepted, passage, suggestion });
    panel.showSuggestions(
      result,
      (index) => {
        const { text } = result.suggestions[index];
        if (editAt(place(), (from, to) => editor.change([{ from, to, insert: text }]))) {
          panel.close();
          void remember([decision(true, text)]);
        }
      },
      () => {
        panel.close();
        void remember(result.suggestions.map(({ text }) => decision(false, text)));
      },
    );
  };
}
