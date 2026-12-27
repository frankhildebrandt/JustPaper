import type { Range } from "@codemirror/state";
import { Decoration, type DecorationSet, type EditorView, type ViewUpdate } from "@codemirror/view";
import type { SourceRange } from "../../highlightRange";
import { IssueCache } from "../../spelling/issueCache";
import type { SpellingIssue, SpellingPort } from "../../spelling/spellingPort";
import { backendFor } from "../backendFor";
import { proseLines } from "../proseLines";

const TYPING_PAUSE_MS = 400;

/**
 * Marks the issues of the visible prose, paragraph by paragraph. Answers come
 * from the system in the background; until then a paragraph keeps its marks.
 */
export class SpellingMarks {
  decorations: DecorationSet = Decoration.none;
  private readonly cache: IssueCache;
  private readonly ignored = new Set<string>();
  private typing = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private destroyed = false;

  constructor(
    private readonly view: EditorView,
    private readonly port: SpellingPort,
  ) {
    this.cache = new IssueCache(port.check);
    this.schedule();
  }

  update(update: ViewUpdate): void {
    if (update.docChanged) {
      this.typing = update.transactions.some(
        (transaction) => transaction.isUserEvent("input.type") || transaction.isUserEvent("delete"),
      );
      this.decorations = this.decorations.map(update.changes);
    } else if (update.selectionSet) {
      this.typing = false;
    }
    if (update.viewportChanged || update.transactions.length > 0) {
      this.decorations = this.draw(update.view);
      this.schedule();
    }
  }

  destroy(): void {
    this.destroyed = true;
    clearTimeout(this.timer);
  }

  /** The smallest marked passage around `pos`, at its place in the document. */
  issueAt(pos: number): SpellingIssue | undefined {
    let found: SpellingIssue | undefined;
    this.decorations.between(pos, pos, (from, to, { spec }) => {
      if (!found || to - from < found.to - found.from) {
        found = { ...(spec.issue as SpellingIssue), from, to };
      }
    });
    return found;
  }

  /** Marks the word at the caret too, as if the writer had moved on. */
  async finishWord(): Promise<void> {
    this.typing = false;
    await this.check();
    this.redraw();
  }

  /** Hides an issue in this window until it closes. */
  ignore(issue: SpellingIssue): void {
    this.ignored.add(this.ignoreKey(issue));
    this.redraw();
  }

  /** Teaches the system a word, then checks the text again. */
  async learn(word: string): Promise<void> {
    await this.port.learn(word);
    this.cache.clear();
    await this.check();
  }

  private schedule(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.check(), this.typing ? TYPING_PAUSE_MS : 0);
  }

  private async check(): Promise<void> {
    const { state } = this.view;
    const texts = this.lines(this.view).map(({ from, to }) => state.sliceDoc(from, to));
    if (await this.cache.request(texts)) {
      this.redraw();
    }
  }

  /** An empty transaction makes the editor read the marks again. */
  private redraw(): void {
    if (!this.destroyed) {
      this.view.dispatch({});
    }
  }

  /** The paragraphs to mark. As in the web view, a text for reading only has none. */
  private lines({ state, viewport }: EditorView): SourceRange[] {
    return state.readOnly ? [] : proseLines(state, viewport.from, viewport.to);
  }

  private draw(view: EditorView): DecorationSet {
    const { state } = view;
    const lines = this.lines(view);
    if (lines.length === 0) {
      return Decoration.none;
    }
    const markup = backendFor(state).inlineMarkup(state, {
      from: lines[0].from,
      to: lines[lines.length - 1].to,
    });
    const caret = state.selection.main.head;
    const marks = lines
      .flatMap((line) => this.marksIn(line, state.sliceDoc(line.from, line.to)))
      .filter(
        ({ from, to, value }) =>
          !(this.typing && from <= caret && caret <= to) &&
          !markup.some((range) => from < range.to && range.from < to) &&
          !this.ignored.has(this.ignoreKey({ ...value.spec.issue, from, to })),
      );
    return Decoration.set(marks, true);
  }

  /** The marks of a paragraph, or the ones it already shows while the answer is out. */
  private marksIn(line: SourceRange, text: string): Range<Decoration>[] {
    const issues = this.cache.get(text);
    if (issues) {
      return issues.map((issue) => markOf(issue).range(line.from + issue.from, line.from + issue.to));
    }
    const shown: Range<Decoration>[] = [];
    this.decorations.between(line.from, line.to, (from, to, mark) => {
      shown.push(mark.range(from, to));
    });
    return shown;
  }

  /** A word is ignored everywhere, a grammar issue only in its paragraph. */
  private ignoreKey({ kind, from, to }: SpellingIssue): string {
    const { state } = this.view;
    const passage = state.sliceDoc(from, to);
    return kind === "spelling" ? passage : `${passage}\n${state.doc.lineAt(from).text}`;
  }
}

function markOf(issue: SpellingIssue): Decoration {
  return Decoration.mark({ class: `spelling-mark is-${issue.kind}`, issue });
}
