import type { Text, TextIterator } from "@codemirror/state";
import type { Input } from "@lezer/common";

/**
 * Lezer input over a CodeMirror document, served line by line so the parser
 * never needs the flattened document string. Text before `blankTo` (the
 * frontmatter) is served as spaces, so the parser sees blank lines there
 * while every position stays absolute.
 */
export class DocInput implements Input {
  readonly lineChunks = true;
  private cursor: TextIterator;
  private cursorPos = 0;
  private current = "";

  constructor(
    private readonly doc: Text,
    private readonly blankTo = 0,
  ) {
    this.cursor = doc.iter();
  }

  /** The document length in UTF-16 code units. */
  get length(): number {
    return this.doc.length;
  }

  /** Returns the text from `pos` up to (or the line break at) the next line end. */
  chunk(pos: number): string {
    const start = this.currentStart();
    if (pos >= start && pos < this.cursorPos) {
      return this.masked(this.current.slice(pos - start), pos);
    }
    if (pos < start) {
      this.rewind();
    }
    this.current = this.cursor.next(pos - this.cursorPos).value;
    this.cursorPos = pos + this.current.length;
    return this.masked(this.current, pos);
  }

  /** Reads `[from, to)`, served from the current chunk when it covers the range. */
  read(from: number, to: number): string {
    const start = this.currentStart();
    const text =
      from < start || to > this.cursorPos
        ? this.doc.sliceString(from, to)
        : this.current.slice(from - start, to - start);
    return this.masked(text, from);
  }

  /** `text` (starting at `from`) with everything before `blankTo` turned into spaces. */
  private masked(text: string, from: number): string {
    if (from >= this.blankTo) {
      return text;
    }
    const blank = Math.min(text.length, this.blankTo - from);
    return text.slice(0, blank).replace(/[^\n]/g, " ") + text.slice(blank);
  }

  /** Document offset where the current chunk starts. */
  private currentStart(): number {
    return this.cursorPos - this.current.length;
  }

  /** Restarts iteration at the document start, for backward reads. */
  private rewind(): void {
    this.cursor = this.doc.iter();
    this.cursorPos = 0;
    this.current = "";
  }
}
