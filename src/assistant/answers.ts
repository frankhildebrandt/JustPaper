import { toLf } from "../lineEndings";
import type { AssistantAnswer } from "./assistantPort";

const MAX_SUGGESTIONS = 3;

type Suggestion = { text: string; reason: string };

export type Suggestions = { note: string; suggestions: Suggestion[] };

export type Source = { title: string; url: string; quote: string };

export type Verdict = "supported" | "contradicted" | "unclear";

export type Claim = {
  claim: string;
  verdict: Verdict;
  explanation: string;
  sources: Source[];
};

type Lesson = { profile: string; summary: string };

/**
 * Reads the first three suggestions, without empty ones and mere repetitions of `passage`.
 * They keep the line breaks they start with, which matter for a continuation.
 */
export function readSuggestions(answer: AssistantAnswer, passage: string): Suggestions {
  return read(answer, ({ note, suggestions }: Suggestions) => ({
    note,
    suggestions: suggestions
      .map(({ text, reason }) => ({ text: toLf(text).trimEnd(), reason }))
      .filter(({ text }) => text !== "" && text.trim() !== passage.trim())
      .slice(0, MAX_SUGGESTIONS),
  }));
}

/**
 * Reads the checked claims. Only sources that the search really returned
 * survive, and a verdict without such a source becomes "unclear".
 */
export function readClaims(answer: AssistantAnswer): Claim[] {
  const found = new Set(answer.found.map(pageAddress));
  return read(answer, ({ claims }: { claims: Claim[] }) => claims.map((claim) => withFoundSources(claim, found)));
}

function withFoundSources(claim: Claim, found: ReadonlySet<string>): Claim {
  const sources = claim.sources.filter(({ url }) => isWebAddress(url) && found.has(pageAddress(url)));
  return sources.length > 0
    ? { ...claim, sources }
    : { ...claim, sources, verdict: "unclear", explanation: "Dazu fand die Suche keine nachprüfbare Quelle." };
}

export function readLesson(answer: AssistantAnswer): Lesson {
  const { lesson, isEmpty } = read(answer, (lesson: Lesson) => ({ lesson, isEmpty: lesson.profile.trim() === "" }));
  if (isEmpty) {
    throw new Error("Das neue Stilprofil war leer. Dein bisheriges bleibt unverändert.");
  }
  return lesson;
}

/** Takes what `pick` needs out of the answer; whatever it stumbles over makes the answer unreadable. */
function read<A, T>(answer: AssistantAnswer, pick: (content: A) => T): T {
  try {
    return pick(JSON.parse(answer.text) as A);
  } catch {
    throw new Error("Die KI hat unverständlich geantwortet. Versuch es noch einmal.");
  }
}

function isWebAddress(url: string): boolean {
  return /^https?:\/\//.test(url) && URL.canParse(url);
}

/** The page without its fragment, tracking parameters, and trailing slash. */
function pageAddress(url: string): string {
  if (!URL.canParse(url)) {
    return url;
  }
  const { host, pathname, searchParams } = new URL(url);
  for (const name of [...searchParams.keys()]) {
    if (/^(?:utm_|trk$|ref$)/.test(name)) {
      searchParams.delete(name);
    }
  }
  return `${host}${pathname.replace(/\/$/, "")}?${searchParams}`;
}
