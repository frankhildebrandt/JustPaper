/** A calm speech, slower than everyday talk. */
const SPOKEN_WORDS_PER_MINUTE = 130;

/** "1 Wort", "1.200 Wörter", or "12 von 1.200 Wörtern" with a selection. */
export function wordCountLabel(count: number, selected = 0): string {
  const total = count.toLocaleString("de-DE");
  if (selected > 0) {
    return `${selected.toLocaleString("de-DE")} von ${total} ${count === 1 ? "Wort" : "Wörtern"}`;
  }
  return count === 1 ? "1 Wort" : `${total} Wörter`;
}

/** The rounded time to speak `words` aloud, or nothing below a minute. */
export function speakingTimeLabel(words: number): string {
  const minutes = Math.round(words / SPOKEN_WORDS_PER_MINUTE);
  if (minutes === 0) {
    return "";
  }
  return minutes < 60 ? `≈ ${minutes} Min. Rede` : `≈ ${Math.round(minutes / 60)} Std. Rede`;
}
