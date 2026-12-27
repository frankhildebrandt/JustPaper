export type Decision = {
  accepted: boolean;
  passage: string;
  suggestion: string;
};

const HEADING = "## Entscheidungen";
const DECISION = /^- (?:Übernommen|Abgelehnt): /;
const MAX_DECISIONS = 30;
const MAX_QUOTE = 160;

/**
 * Notes `decisions` at the end of the style profile. The oldest ones give way,
 * so the profile stays short; everything the writer added stays as it is.
 */
export function withDecisions(profile: string, decisions: readonly Decision[]): string {
  const lines = profile.trimEnd().split("\n");
  const surplus = lines.filter((line) => DECISION.test(line)).length + decisions.length - MAX_DECISIONS;
  let dropped = 0;
  const kept = lines.filter((line) => !(DECISION.test(line) && dropped++ < surplus));
  const heading = kept.includes(HEADING) ? [] : ["", HEADING, ""];
  return [...kept, ...heading, ...decisions.map(decisionLine), ""].join("\n");
}

function decisionLine({ accepted, passage, suggestion }: Decision): string {
  return `- ${accepted ? "Übernommen" : "Abgelehnt"}: ${quoted(passage)} → ${quoted(suggestion)}`;
}

function quoted(text: string): string {
  const line = text.trim().replace(/\s*\n\s*/g, " / ");
  return `„${line.length > MAX_QUOTE ? `${line.slice(0, MAX_QUOTE)} …` : line}“`;
}
