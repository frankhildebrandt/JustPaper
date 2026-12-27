import type { SpellingIssue, SpellingPort } from "./spellingPort";

/** Plenty for the paragraphs of a long book. */
const MAX_TEXTS = 5000;

/**
 * Remembers what the system found in each paragraph. The text itself is the
 * key, so an answer that arrives after an edit never reaches the new text.
 */
export class IssueCache {
  private answers = new Map<string, SpellingIssue[] | undefined>();

  constructor(private readonly check: SpellingPort["check"]) {}

  /** The issues of `text`, or undefined while they are unknown. */
  get(text: string): SpellingIssue[] | undefined {
    return this.answers.get(text);
  }

  /** Forgets every answer, those still on their way included. */
  clear(): void {
    this.answers = new Map();
  }

  /** Asks for the texts nobody asked for yet. Resolves to whether answers came. */
  async request(texts: readonly string[]): Promise<boolean> {
    const { answers } = this;
    const missing = [...new Set(texts)].filter((text) => !answers.has(text));
    if (missing.length === 0) {
      return false;
    }
    missing.forEach((text) => answers.set(text, undefined));
    try {
      const found = await this.check(missing);
      missing.forEach((text, index) => answers.set(text, found[index]));
    } catch {
      missing.forEach((text) => answers.delete(text));
      return false;
    }
    dropOldest(answers, answers.size - MAX_TEXTS);
    return true;
  }
}

function dropOldest(answers: Map<string, unknown>, count: number): void {
  for (const text of [...answers.keys()].slice(0, Math.max(0, count))) {
    answers.delete(text);
  }
}
