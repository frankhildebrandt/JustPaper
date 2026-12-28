import type { AppSettings, RhymePurity } from "../settings";

/** How the writer wants a passage to rhyme. An empty scheme leaves it to the AI. */
export type RhymeOptions = Pick<AppSettings, "rhymeScheme" | "innerRhymes" | "rhymeSyllables" | "rhymePurity">;

const PURITY: Record<RhymePurity, string> = {
  pure: 'pure rhymes only. All sounds of the rhyming syllables agree, as in "Nacht" and "Macht".',
  rough: 'pure and rough rhymes. In a rough rhyme, at most one sound differs a little, as in "Freude" and "Weide".',
  vowels: 'pure rhymes, rough ones, and those that share only their vowels, as in "Straße" and "Tage".',
};

/** Returns the scheme in capitals, or nothing unless `text` is 1 to 16 letters from A to Z. */
export function parseScheme(text: string): string | undefined {
  const scheme = text.trim();
  return /^[a-z]{1,16}$/i.test(scheme) ? scheme.toUpperCase() : undefined;
}

/** Puts the choices into sentences for the AI, one for each line of a list. */
export function rhymeOrder({ rhymeScheme, innerRhymes, rhymeSyllables, rhymePurity }: RhymeOptions): string {
  return [
    `Rhyme scheme: ${schemeOrder(rhymeScheme)}`,
    innerRhymes
      ? "Inner rhymes: yes. In every version, words inside the lines rhyme as well, with each other or with the line endings."
      : "Inner rhymes: no. Only the line endings rhyme.",
    `Rhyming syllables: ${syllableOrder(rhymeSyllables)} Count from the stressed vowel where the rhyme starts to the end of the line, across several words if needed: "Nacht" and "Macht" rhyme on 1 syllable, "Leben" and "geben" on 2, "lebende" and "gebende" on 3.`,
    `Purity: ${PURITY[rhymePurity]}`,
  ]
    .map((sentence) => `- ${sentence}`)
    .join("\n");
}

/** Without a letter that comes twice, a scheme only rhymes across its rounds: AB goes on as ABAB. */
function schemeOrder(scheme: string): string {
  if (scheme === "") {
    return "keep the one the passage already has. If it has none, pick the one that fits it best and stay with it.";
  }
  const hasRhyme = new Set(scheme).size < scheme.length;
  const rounds = hasRhyme
    ? "Lines with the same letter rhyme with each other, and a letter that appears only once stands for a line without a rhyme. If the version is longer than the scheme, start the scheme over with new rhymes, and end with a complete round."
    : "Go through it at least twice, always with the same rhymes, so that all lines with the same letter rhyme with each other. End with a complete round.";
  return `${scheme}, one letter for each line. ${rounds}`;
}

function syllableOrder(syllables: RhymeOptions["rhymeSyllables"]): string {
  return syllables === 4 ? "4 or more in every end rhyme." : `exactly ${syllables} in every end rhyme.`;
}
