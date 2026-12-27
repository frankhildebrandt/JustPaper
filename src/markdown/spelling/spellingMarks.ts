import type { EditorState, Line, Range } from "@codemirror/state";
import { Decoration, type DecorationSet, type EditorView, type ViewUpdate } from "@codemirror/view";
import type { SourceRange } from "../../highlightRange";
import { IssueCache } from "../../spelling/issueCache";
import type { SpellingIssue, SpellingPort } from "../../spelling/spellingPort";
import { backendFor } from "../backendFor";
import { proseLines } from "../proseLines";

const TYPING_PAUSE_MS = 400;

const WORD_CHAR = /[\p{L}\p{N}]/u;

/** An issue at its place in the document, with the paragraph it was found in. */
export type MarkedIssue = SpellingIssue & { line: Line };

/** What a mark remembers: the issue, and the text it depends on. */
type MarkSpec = { issue: SpellingIssue; basis: string };

/**
 * Marks the issues of the visible prose, paragraph by paragraph. Answers come
 * from the system in the background; until then a paragraph keeps the marks
 * that its edits left valid. `ignored` holds what the writer dismissed.
 */
export class SpellingMarks {
  decorations: DecorationSet = Decoration.none;
  private readonly cache: IssueCache;
  private typing = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private destroyed = false;

  constructor(
    private readonly view: EditorView,
    private readonly port: SpellingPort,
    private readonly ignored: Set<string>,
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

  /** The smallest marked passage around `pos`. */
  issueAt(pos: number): MarkedIssue | undefined {
    let found: MarkedIssue | undefined;
    this.decorations.between(pos, pos, (from, to, { spec }) => {
      if (!found || to - from < found.to - found.from) {
        found = { ...(spec as MarkSpec).issue, from, to, line: this.view.state.doc.lineAt(from) };
      }
    });
    return found;
  }

  /**
   * Whether these marks are still in use and `line` still stands where it
   * was, unchanged and open to edits. Everything that was started for a
   * paragraph and ends later asks this first.
   */
  isCurrent(line: Line): boolean {
    const { doc, readOnly } = this.view.state;
    if (this.destroyed || readOnly || line.from > doc.length) {
      return false;
    }
    const now = doc.lineAt(line.from);
    return now.from === line.from && now.text === line.text;
  }

  /** Marks the word at the caret too, as if the writer had moved on. */
  async finishWord(): Promise<void> {
    this.typing = false;
    await this.request();
    this.redraw();
  }

  /** Hides a word everywhere, or a grammar issue in its paragraph. */
  ignore(issue: SpellingIssue): void {
    this.ignored.add(ignoreKey(this.view.state, issue));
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
    if (await this.request()) {
      this.redraw();
    }
  }

  /** Waits for the answers to the visible text. Resolves to whether new ones came. */
  private request(): Promise<boolean> {
    const { state } = this.view;
    return this.cache.request(this.lines(this.view).map(({ from, to }) => state.sliceDoc(from, to)));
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
      .flatMap((line) => this.marksIn(state, line))
      .filter(
        ({ from, to, value }) =>
          !(this.typing && from < caret && caret <= to) &&
          !markup.some((range) => from < range.to && range.from < to) &&
          !this.ignored.has(ignoreKey(state, { ...(value.spec as MarkSpec).issue, from, to })),
      );
    return Decoration.set(marks, true);
  }

  /** The marks of a paragraph, or the ones still valid while the answer is out. */
  private marksIn(state: EditorState, line: SourceRange): Range<Decoration>[] {
    const text = state.sliceDoc(line.from, line.to);
    const issues = this.cache.get(text);
    if (issues) {
      return issues.map((issue) =>
        markOf(issue, text).range(line.from + issue.from, line.from + issue.to),
      );
    }
    const kept: Range<Decoration>[] = [];
    this.decorations.between(line.from, line.to, (from, to, mark) => {
      if (survives(state, mark.spec as MarkSpec, from, to)) {
        kept.push(mark.range(from, to));
      }
    });
    return kept;
  }
}

/** Grammar depends on the whole paragraph, spelling only on the word. */
function markOf(issue: SpellingIssue, paragraph: string): Decoration {
  const basis = issue.kind === "grammar" ? paragraph : paragraph.slice(issue.from, issue.to);
  const spec: MarkSpec = { issue, basis };
  return Decoration.mark({ class: `spelling-mark is-${issue.kind}`, ...spec });
}

/** Whether a mark that moved to `from..to` still covers what the system judged. */
function survives(state: EditorState, { issue, basis }: MarkSpec, from: number, to: number): boolean {
  if (issue.kind === "grammar") {
    return state.doc.lineAt(from).text === basis;
  }
  const around = state.sliceDoc(Math.max(0, from - 1), from) + state.sliceDoc(to, to + 1);
  return state.sliceDoc(from, to) === basis && !WORD_CHAR.test(around);
}

function ignoreKey(state: EditorState, { kind, from, to }: SpellingIssue): string {
  const passage = state.sliceDoc(from, to);
  return kind === "spelling" ? passage : `${passage}\n${state.doc.lineAt(from).text}`;
}
