import type { SourceRange } from "../highlightRange";
import type { PaperEditor } from "../markdown/editor";
import type { FollowedRange } from "../markdown/followedRange";
import type { RhymeFinder } from "../markdown/rhymeColors";
import type { SettingsBinding } from "../settings";
import { readClaims, readLesson, readSuggestions, type Source } from "./answers";
import { asFailure, failureText, type Access, type AssistantAnswer, type AssistantPort, type AssistantRequest } from "./assistantPort";
import { contextAt } from "./continuation";
import { footnoteChanges } from "./footnote";
import { INSTRUCTIONS, instructionFor, type InstructionName } from "./instructions";
import type { AssistantPanel, NoticeOptions } from "./panel";
import { partSaying, passageAt, passageBefore, trimmed, type Passage } from "./passage";
import { checkRequest, continueRequest, improveRequest, learnRequest, sourcesRequest } from "./requests";
import { bindRhymePassage } from "./rhymePassage";
import { openStyle } from "./styleProfile";
import { bindSuggestions } from "./suggestions";

const MAX_PASSAGE = 6_000;
const MAX_SAMPLE = 60_000;

/** Where a text is now; undefined once it was changed itself. */
export type Place = FollowedRange["place"];

/** Runs `work` for the panel called `title` and follows the text at `range`. */
export type Start = (
  title: string,
  work: (access: Access, isCurrent: () => boolean, place: Place) => Promise<void>,
  range: SourceRange,
) => Promise<void>;

/** Sends the request that `build` returns and hands its answer to `use`. */
export type Ask = (
  title: string,
  build: () => Promise<AssistantRequest>,
  use: (answer: AssistantAnswer, isCurrent: () => boolean, place: Place) => void | Promise<void>,
  range?: SourceRange,
) => Promise<void>;

type AssistantDeps = {
  editor: Pick<PaperEditor, "getDocument" | "getSelection" | "select" | "follow" | "kind" | "isReading" | "change">;
  panel: AssistantPanel;
  port: AssistantPort;
  settings: Pick<SettingsBinding, "get" | "update">;
  /** Finds what rhymes in a suggested text, without the AI. */
  findRhymes: RhymeFinder;
  openSettings: () => void;
  openUrl: (url: string) => void;
};

export type Assistant = {
  improve: () => Promise<void>;
  /** Suggests how the text could go on at the caret, or at the end of the selection. */
  continueText: () => Promise<void>;
  /** Asks how the passage should rhyme, and then for versions that do. */
  rhyme: () => Promise<void>;
  check: () => Promise<void>;
  findSources: () => Promise<void>;
  /** Learns the writer's style from the selection or the whole document. */
  learn: () => Promise<void>;
  openStyle: () => Promise<void>;
};

/**
 * An editor at the writer's side: it reads only what they point at, suggests,
 * and changes the text only when they pick something.
 */
export function createAssistant(deps: AssistantDeps): Assistant {
  const { editor, panel, port, settings, openSettings } = deps;
  let latest = 0;
  let followed: FollowedRange[] = [];

  /** Follows the text at `range` until the panel closes or another request starts. */
  const follow = (range: SourceRange): Place => {
    const text = editor.follow(range);
    followed.push(text);
    return text.place;
  };

  const stopFollowing = (): void => {
    followed.forEach(({ stop }) => stop());
    followed = [];
  };
  panel.onLeave(stopFollowing);

  /**
   * Shows that `work` is on its way, or the settings while the AI is off. Work
   * that is still running is cancelled first. `work` asks `isCurrent` after
   * waiting for something: it no longer is once other work replaced it or its
   * panel was closed. `place` tells where the text at `range` is by then.
   * Failures are shown in the panel.
   */
  const start: Start = async (title, work, range) => {
    const { assistant: access } = settings.get();
    if (access === "off") {
      openSettings();
      return;
    }
    stopFollowing();
    const place = follow(range);
    panel.showBusy(title, () => {
      latest += 1;
      port.cancel();
    });
    latest += 1;
    const current = latest;
    const isCurrent = (): boolean => current === latest;
    try {
      await work(access, isCurrent, place);
    } catch (error) {
      if (isCurrent()) showFailure(title, error);
    }
  };

  /** Sends one request and hands its answer to `use`, unless it is no longer current by then. */
  const ask: Ask = (title, build, use, range = { from: 0, to: 0 }) => {
    const { assistantModel, assistantEffort } = settings.get();
    return start(
      title,
      async (access, isCurrent, place) => {
        const request = await build();
        if (!isCurrent()) return;
        const answer = await port.ask(access, request, {
          model: assistantModel || null,
          effort: assistantEffort || null,
        });
        if (isCurrent()) await use(answer, isCurrent, place);
      },
      range,
    );
  };

  const setUp = (): void => {
    panel.close();
    openSettings();
  };

  /** Shows a notice in place of a running request, which ends with it. */
  const interrupt = (notice: NoticeOptions): void => {
    panel.close();
    panel.showNotice(notice);
  };

  const showFailure = (title: string, error: unknown): void => {
    const { kind } = asFailure(error);
    if (kind === "cancelled") {
      panel.close();
      return;
    }
    const needsSetup = ["missing", "signedOut", "rejected", "model"].includes(kind);
    panel.showNotice({
      title,
      text: failureText(error),
      actions: needsSetup ? [{ text: "Einrichten", run: setUp }] : [],
    });
  };

  /** Returns the text to work on and selects it, so the writer sees what is sent. */
  const takePassage = (title: string, find = passageAt): Passage | undefined => {
    const passage = find(editor.getDocument(), editor.getSelection());
    if (!fits(title, passage.text, MAX_PASSAGE)) {
      return undefined;
    }
    if (settings.get().assistant !== "off") editor.select(passage.from, passage.to);
    return passage;
  };

  const fits = (title: string, text: string, limit: number): boolean => {
    if (text !== "" && text.length <= limit) {
      return true;
    }
    interrupt({
      title,
      text:
        text === ""
          ? "Hier steht noch nichts. Schreib oder markiere erst eine Stelle."
          : `Das sind ${text.length.toLocaleString("de-DE")} Zeichen, höchstens ${limit.toLocaleString("de-DE")} gehen auf einmal. Markiere ein kürzeres Stück.`,
    });
    return false;
  };

  const showUnchanged = (text: string): void => panel.showNotice({ title: "Nichts geändert", text });
  const showChanged = (): void => showUnchanged("Die Stelle hat sich inzwischen verändert.");

  /** Runs `edit` at `place`, if the text there is still the one that was sent. */
  const editAt = (place: SourceRange | undefined, edit: (from: number, to: number) => void): boolean => {
    if (place === undefined) {
      showChanged();
      return false;
    }
    if (editor.isReading()) {
      showUnchanged("Im Lesemodus bleibt der Text, wie er ist.");
      return false;
    }
    edit(place.from, place.to);
    return true;
  };

  const showSuggestions = bindSuggestions({ editor, panel, port, editAt, interrupt });
  const rhymePassage = bindRhymePassage({ ...deps, start, ask, showSuggestions, showChanged });

  const cite = (place: SourceRange | undefined, source: Source): void => {
    editAt(place, (_from, to) => {
      editor.change(footnoteChanges(editor.kind(), editor.getDocument(), to, source));
    });
  };

  /** Brings back the profile from before the assistant `learned` another one. */
  const restoreStyle = async (previous: string, learned: string): Promise<void> => {
    panel.close();
    try {
      await port.writeStyle(previous, learned);
    } catch (error) {
      interrupt({ title: "Stilprofil", text: failureText(error) });
    }
  };

  const showStyle = async (): Promise<void> => {
    const problem = await openStyle(port);
    if (problem !== undefined) interrupt({ title: "Stilprofil", text: problem });
  };

  const research = async (
    name: InstructionName,
    request: (instruction: string, text: string) => AssistantRequest,
  ): Promise<void> => {
    const { title } = INSTRUCTIONS[name];
    const passage = takePassage(title);
    if (passage === undefined) {
      return;
    }
    await ask(
      title,
      async () => request(await instructionFor(name, port), passage.text),
      (answer, _isCurrent, place) => {
        const claims = readClaims(answer);
        if (claims.length === 0) {
          panel.showNotice({ title, text: "In dieser Stelle steht keine Behauptung, die sich prüfen lässt." });
          return;
        }
        const now = place();
        const places = new Map(
          claims.map((claim) => [claim, now && follow(partSaying({ ...now, text: passage.text }, claim.claim))]),
        );
        panel.showClaims(claims, ({ url }) => deps.openUrl(url), (source, claim) => cite(places.get(claim)?.(), source));
      },
      passage,
    );
  };

  return {
    improve: async () => {
      const { title } = INSTRUCTIONS.improve;
      const passage = takePassage(title);
      if (passage === undefined) {
        return;
      }
      await ask(
        title,
        async () => improveRequest(await instructionFor("improve", port), passage.text, await port.readStyle()),
        (answer, _isCurrent, place) => showSuggestions(passage.text, place, readSuggestions(answer, passage.text)),
        passage,
      );
    },
    continueText: async () => {
      const { title } = INSTRUCTIONS.continue;
      const { to } = editor.getSelection();
      const context = contextAt(editor.getDocument(), to);
      const { before } = context;
      if (before.trim() === "") {
        interrupt({ title, text: "Vor dem Cursor steht noch nichts. Schreib erst ein paar Worte." });
        return;
      }
      await ask(
        title,
        async () => continueRequest(await instructionFor("continue", port), context, await port.readStyle()),
        (answer, _isCurrent, place) => showSuggestions(before, place, readSuggestions(answer, before), { continues: true }),
        { from: to, to },
      );
    },
    rhyme: async () => {
      const passage = takePassage(INSTRUCTIONS.rhyme.title, passageBefore);
      if (passage !== undefined) {
        await rhymePassage(passage);
      }
    },
    check: () => research("check", checkRequest),
    findSources: () => research("sources", sourcesRequest),
    learn: async () => {
      const { title } = INSTRUCTIONS.learn;
      const source = editor.getDocument();
      const { from, to } = editor.getSelection();
      const { text } = trimmed(source, from === to ? { from: 0, to: source.length } : { from, to });
      if (!fits(title, text, MAX_SAMPLE)) {
        return;
      }
      let known = "";
      await ask(
        title,
        async () => {
          known = await port.readStyle();
          return learnRequest(await instructionFor("learn", port), text, known);
        },
        async (answer, isCurrent) => {
          const { profile, summary } = readLesson(answer);
          await port.writeStyle(profile, known);
          if (!isCurrent()) return;
          panel.showNotice({
            title: "Stilprofil aktualisiert",
            text: summary,
            actions: [
              { text: "Ansehen", run: () => void showStyle() },
              { text: "Zurücknehmen", run: () => void restoreStyle(known, profile) },
            ],
          });
        },
      );
    },
    openStyle: showStyle,
  };
}
