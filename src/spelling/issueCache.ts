import type { SpellingIssue, SpellingPort } from "./spellingPort";

/** Plenty for the paragraphs of a long book. */
const MAX_TEXTS = 5000;

type Answers = Map<string, SpellingIssue[]>;

/**
 * Remembers what the system found in each paragraph. The text itself is the
 * key, so an answer that arrives after an edit never reaches the new text.
 */
export class IssueCache {
  private answers: Answers = new Map();
  /** Requests still on their way; each resolves to whether its answer came. */
  private pending = new Map<string, Promise<boolean>>();

  constructor(private readonly check: SpellingPort["check"]) {}

  /** The issues of `text`, or undefined while they are unknown. */
  get(text: string): SpellingIssue[] | undefined {
    return this.answers.get(text);
  }

  /** Forgets every answer, those still on their way included. */
  clear(): void {
    this.answers = new Map();
    this.pending = new Map();
  }

  /**
   * Waits until the system has answered for all `texts`, and asks only for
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

  private async ask(texts: string[], answers: Answers): Promise<boolean> {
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

function dropOldest(answers: Answers): void {
  for (const text of answers.keys()) {
    if (answers.size <= MAX_TEXTS) {
      return;
    }
    answers.delete(text);
  }
}
