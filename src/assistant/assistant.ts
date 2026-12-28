import type { SourceRange } from "../highlightRange";
import type { PaperEditor } from "../markdown/editor";
import type { FollowedRange } from "../markdown/followedRange";
import type { SettingsBinding } from "../settings";
import { readClaims, readLesson, readSuggestions, type Source, type Suggestions } from "./answers";
import { asFailure, failureText, type AssistantAnswer, type AssistantPort, type AssistantRequest } from "./assistantPort";
import { footnoteChanges } from "./footnote";
import type { AssistantPanel, NoticeOptions } from "./panel";
import { partSaying, passageAt, trimmed, type Passage } from "./passage";
import { checkRequest, improveRequest, learnRequest, sourcesRequest } from "./requests";
import { withDecisions, type Decision } from "./styleProfile";

const MAX_PASSAGE = 6_000;
const MAX_SAMPLE = 60_000;

/** Where a text is now; undefined once it was changed itself. */
type Place = FollowedRange["place"];

type AssistantDeps = {
  editor: Pick<PaperEditor, "getDocument" | "getSelection" | "select" | "follow" | "kind" | "isReading" | "change">;
  panel: AssistantPanel;
  port: AssistantPort;
  settings: Pick<SettingsBinding, "get">;
  openSettings: () => void;
  openUrl: (url: string) => void;
};

export type Assistant = {
  improve: () => Promise<void>;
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
   * Sends one request and hands its answer to `use`, unless another request
   * replaced it or its panel was closed. `use` asks `isCurrent` again after
   * waiting for something. `place` tells where the text at `range` is by then.
   * Failures are shown in the panel.
   */
  const ask = async (
    title: string,
    build: () => Promise<AssistantRequest>,
    use: (answer: AssistantAnswer, isCurrent: () => boolean, place: Place) => void | Promise<void>,
    range: SourceRange = { from: 0, to: 0 },
  ): Promise<void> => {
    const access = settings.get().assistant;
    if (access === "off") {
      openSettings();
      return;
    }
    latest += 1;
    const current = latest;
    const isCurrent = (): boolean => current === latest;
    stopFollowing();
    const place = follow(range);
    panel.showBusy(title, () => {
      latest += 1;
      port.cancel();
    });
    try {
      const request = await build();
      if (!isCurrent()) return;
      const answer = await port.ask(access, request);
      if (isCurrent()) await use(answer, isCurrent, place);
    } catch (error) {
      if (isCurrent()) showFailure(title, error);
    }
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
    const needsSetup = ["missing", "signedOut", "rejected"].includes(kind);
    panel.showNotice({
      title,
      text: failureText(error),
      actions: needsSetup ? [{ text: "Einrichten", run: setUp }] : [],
    });
  };

  /** Returns the text to work on and selects it, so the writer sees what is sent. */
  const takePassage = (title: string): Passage | undefined => {
    const passage = passageAt(editor.getDocument(), editor.getSelection());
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

  /** Runs `edit` at `place`, if the text there is still the one that was sent. */
  const editAt = (place: SourceRange | undefined, edit: (from: number, to: number) => void): boolean => {
    if (place === undefined || editor.isReading()) {
      panel.showNotice({
        title: "Nichts geändert",
        text: place ? "Im Lesemodus bleibt der Text, wie er ist." : "Die Stelle hat sich inzwischen verändert.",
      });
      return false;
    }
    edit(place.from, place.to);
    return true;
  };

  const remember = async (decisions: readonly Decision[]): Promise<void> => {
    try {
      const profile = await port.readStyle();
      await port.writeStyle(withDecisions(profile, decisions), profile);
    } catch (error) {
      interrupt({ title: "Stilprofil", text: `Es konnte nicht gespeichert werden. ${failureText(error)}` });
    }
  };

  const showSuggestions = (passage: Passage, place: Place, result: Suggestions): void => {
    const decision = (accepted: boolean, suggestion: string): Decision => ({ accepted, passage: passage.text, suggestion });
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

  const cite = (place: SourceRange | undefined, source: Source): void => {
    editAt(place, (_from, to) => {
      editor.change(footnoteChanges(editor.kind(), editor.getDocument(), to, source));
    });
  };

  const research = async (title: string, request: (text: string) => AssistantRequest): Promise<void> => {
    const passage = takePassage(title);
    if (passage === undefined) {
      return;
    }
    await ask(
      title,
      async () => request(passage.text),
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
      const title = "Stelle verbessern";
      const passage = takePassage(title);
      if (passage === undefined) {
        return;
      }
      await ask(
        title,
        async () => improveRequest(passage.text, await port.readStyle()),
        (answer, _isCurrent, place) => showSuggestions(passage, place, readSuggestions(answer, passage.text)),
        passage,
      );
    },
    check: () => research("Fakten prüfen", checkRequest),
    findSources: () => research("Quellen suchen", sourcesRequest),
    learn: async () => {
      const title = "Stil lernen";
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
          return learnRequest(text, known);
        },
        async (answer, isCurrent) => {
          const { profile, summary } = readLesson(answer);
          await port.writeStyle(profile, known);
          if (!isCurrent()) return;
          panel.showNotice({
            title: "Stilprofil aktualisiert",
            text: summary,
            actions: [{ text: "Ansehen", run: () => void port.openStyle() }],
          });
        },
      );
    },
    openStyle: port.openStyle,
  };
}
