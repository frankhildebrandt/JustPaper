/** Plenty for the paragraphs or stanzas of a long book. */
const MAX_TEXTS = 5000;

/**
 * Remembers what a slow check found in each text. The text itself is the
 * key, so an answer that arrives after an edit never reaches the new text.
 */
export class AnswerCache<Answer> {
  private answers = new Map<string, Answer>();
  /** Requests still on their way; each resolves to whether its answer came. */
  private pending = new Map<string, Promise<boolean>>();

  constructor(private readonly check: (texts: string[]) => Promise<Answer[]>) {}

  /** The answer for `text`, or undefined while it is unknown. */
  get(text: string): Answer | undefined {
    return this.answers.get(text);
  }

  /** Forgets every answer, those still on their way included. */
  clear(): void {
    this.answers = new Map();
    this.pending = new Map();
  }

  /**
   * Waits until there is an answer for all `texts`, and asks only for
   * those that nobody asked for yet. Resolves to whether answers came.
   */
  async request(texts: readonly string[]): Promise<boolean> {
    const { answers, pending } = this;
    const unknown = [...new Set(texts)].filter((text) => !answers.has(text));
    const missing = unknown.filter((text) => !pending.has(text));
    if (missing.length > 0) {
      const answer = this.ask(missing, answers).finally(() => {
        missing.forEach((text) => pending.delete(text));
      });
      missing.forEach((text) => pending.set(text, answer));
    }
    const came = await Promise.all(new Set(unknown.map((text) => pending.get(text))));
    return came.includes(true);
  }

  private async ask(texts: string[], answers: Map<string, Answer>): Promise<boolean> {
    try {
      const found = await this.check(texts);
      texts.forEach((text, index) => answers.set(text, found[index]));
    } catch {
      return false;
    }
    dropOldest(answers);
    return true;
  }
}

function dropOldest(answers: Map<string, unknown>): void {
  for (const text of answers.keys()) {
    if (answers.size <= MAX_TEXTS) {
      return;
    }
    answers.delete(text);
  }
}
