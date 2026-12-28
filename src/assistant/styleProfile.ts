import { detectLineEnding, toLf, withLineEnding } from "../lineEndings";
import type { AssistantPort } from "./assistantPort";

export type Decision = {
  accepted: boolean;
  passage: string;
  suggestion: string;
  /** Whether the suggestion goes on after the passage instead of replacing it. */
  continues?: boolean;
};

const HEADING = "## Entscheidungen";
const SECTION_START = /^#{1,2} /;
const DECISION = /^- (?:Übernommen|Abgelehnt): /;
const MAX_DECISIONS = 30;
const MAX_QUOTE = 160;

/** Shows the style profile as a document. Returns why that failed, worded for the user. */
export function openStyle(port: Pick<AssistantPort, "openStyle">): Promise<string | undefined> {
  return port.openStyle().then(
    () => undefined,
    () => "Dein Stilprofil lässt sich nicht öffnen.",
  );
}

/**
 * Notes `decisions` at the end of their section of the style profile. The oldest
 * ones there give way, so the profile stays short; everything the writer added
 * stays as it is.
 */
export function withDecisions(profile: string, decisions: readonly Decision[]): string {
  const lines = toLf(profile).trimEnd().split("\n");
  if (!lines.includes(HEADING)) {
    lines.push("", HEADING);
  }
  const start = lines.indexOf(HEADING) + 1;
  const next = lines.findIndex((line, index) => index >= start && SECTION_START.test(line));
  const end = next < 0 ? lines.length : next;
  const section = withLatest(lines.slice(start, end), decisions.map(decisionLine));
  const text = [...lines.slice(0, start), "", section, "", ...lines.slice(end)].join("\n");
  return withLineEnding(`${text.trimEnd()}\n`, detectLineEnding(profile));
}

/** Adds the `latest` decisions to the lines of a section and drops the oldest surplus ones. */
function withLatest(section: readonly string[], latest: readonly string[]): string {
  const surplus = section.filter((line) => DECISION.test(line)).length + latest.length - MAX_DECISIONS;
  let dropped = 0;
  const kept = section.filter((line) => !(DECISION.test(line) && dropped++ < surplus));
  return [...withoutOuterBlanks(kept), ...latest].join("\n");
}

/** Leaves out the blank lines at both ends. */
function withoutOuterBlanks(lines: readonly string[]): readonly string[] {
  const isWritten = (line: string): boolean => line.trim() !== "";
  return lines.filter((_, index) => lines.slice(0, index + 1).some(isWritten) && lines.slice(index).some(isWritten));
}

function decisionLine({ accepted, passage, suggestion, continues }: Decision): string {
  const change = continues ? `${quoted(passage, lastWords)} weiter mit` : `${quoted(passage)} →`;
  return `- ${accepted ? "Übernommen" : "Abgelehnt"}: ${change} ${quoted(suggestion)}`;
}

/** Quotes `text` in one line, cut where it gets long. */
export function quoted(text: string, shorten = firstLetters): string {
  const line = text.trim().replace(/\s*\n\s*/g, " / ");
  return `„${line.length > MAX_QUOTE ? shorten(line) : line}“`;
}

/** Leaves out an emoji that the cut would halve. */
function firstLetters(line: string): string {
  return `${line.slice(0, MAX_QUOTE).replace(/[\uD800-\uDBFF]$/, "")} …`;
}

/** Leaves out the word that the cut would break, or only a halved emoji if there is no blank. */
function lastWords(line: string): string {
  return `… ${line.slice(-MAX_QUOTE).replace(/^(?:\S*\s+|[\uDC00-\uDFFF])/, "")}`;
}
