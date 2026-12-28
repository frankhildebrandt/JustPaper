import type { SourceRange } from "../highlightRange";
import type { FollowedRange } from "../markdown/followedRange";
import type { PaperEditor } from "../markdown/editor";
import type { RhymeFinder } from "../markdown/rhymeColors";
import type { SettingsBinding } from "../settings";
import { readSuggestions } from "./answers";
import type { Access, AssistantAnswer, AssistantPort, AssistantRequest } from "./assistantPort";
import { INSTRUCTIONS, instructionFor } from "./instructions";
import type { AssistantPanel } from "./panel";
import type { Passage } from "./passage";
import { rhymeRequest } from "./requests";
import { rhymeForm, type RhymeWish } from "./rhymeForm";
import type { ShowSuggestions } from "./suggestions";
import { verseText } from "./verseText";

type Place = FollowedRange["place"];

type RhymeDeps = {
  editor: Pick<PaperEditor, "kind">;
  panel: Pick<AssistantPanel, "showForm">;
  port: Pick<AssistantPort, "account" | "readInstruction" | "readStyle">;
  settings: Pick<SettingsBinding, "get" | "update">;
  findRhymes: RhymeFinder;
  start: (
    title: string,
    work: (access: Access, isCurrent: () => boolean, place: Place) => Promise<void>,
    range: SourceRange,
  ) => Promise<void>;
  ask: (
    title: string,
    build: () => Promise<AssistantRequest>,
    use: (answer: AssistantAnswer, isCurrent: () => boolean, place: Place) => void,
    range: SourceRange,
  ) => Promise<void>;
  showSuggestions: ShowSuggestions;
  /** Tells the writer that the passage is no longer the one they pointed at. */
  showChanged: () => void;
};

/**
 * Puts a passage into rhyme. A form asks for the details first, but only once
 * the AI is ready, so nobody fills it in for nothing. The topic of the last
 * attempt stays with its passage, in case the request failed or was cancelled.
 */
export function bindRhymePassage(deps: RhymeDeps): (passage: Passage) => Promise<void> {
  const { editor, panel, port, settings, findRhymes, start, ask, showSuggestions, showChanged } = deps;
  const { title } = INSTRUCTIONS.rhyme;
  let last = { passage: "", topic: "" };

  const showForm = (text: string, place: Place, wish: RhymeWish): void => {
    const submit = (next: RhymeWish): void => {
      const { topic, ...options } = next;
      last = { passage: text, topic };
      settings.update(options);
      const now = place();
      if (now === undefined) {
        showChanged();
      } else {
        void send({ ...now, text }, next);
      }
    };
    panel.showForm(title, rhymeForm(text, wish, submit));
  };

  const send = (passage: Passage, wish: RhymeWish): Promise<void> =>
    ask(
      title,
      async () => rhymeRequest(await instructionFor("rhyme", port), passage.text, wish, await port.readStyle()),
      (answer, _isCurrent, place) =>
        showSuggestions(passage.text, place, readSuggestions(answer, passage.text), {
          textOf: (text) => verseText(text, editor.kind(), findRhymes),
          actions: [{ text: "Andere Vorgaben", run: () => showForm(passage.text, place, wish) }],
        }),
      passage,
    );

  return (passage) =>
    start(
      title,
      async (access, isCurrent, place) => {
        const account = await port.account(access);
        if (!isCurrent()) return;
        if (account !== "signedIn") throw { kind: account };
        showForm(passage.text, place, { ...settings.get(), topic: last.passage === passage.text ? last.topic : "" });
      },
      passage,
    );
}
