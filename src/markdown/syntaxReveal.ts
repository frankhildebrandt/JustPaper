/**
 * Records every caret-containment question a decoration pass asked. The
 * pass output depends on the caret only through these answers, so a caret
 * that answers them all the same way yields identical decorations.
 */
export class RevealTrace {
  private readonly bounds: number[] = [];
  private low = Infinity;
  private high = -Infinity;

  /** Whether `caret` lies in `[from, to]`; the question is recorded. */
  within(caret: number, from: number, to: number): boolean {
    this.bounds.push(from, to);
    this.low = Math.min(this.low, from);
    this.high = Math.max(this.high, to);
    return caret >= from && caret <= to;
  }

  /** True when carets `a` and `b` answer every recorded question alike. */
  agrees(a: number, b: number): boolean {
    if (a === b || (this.outside(a) && this.outside(b))) {
      return true;
    }
    for (let index = 0; index < this.bounds.length; index += 2) {
      const from = this.bounds[index];
      const to = this.bounds[index + 1];
      if ((a >= from && a <= to) !== (b >= from && b <= to)) {
        return false;
      }
    }
    return true;
  }

  /** A caret outside every recorded range answers all questions with "no". */
  private outside(caret: number): boolean {
    return caret < this.low || caret > this.high;
  }
}

export type CaretRevealOptions = {
  showMarks: boolean;
  caret?: number;
  trace?: RevealTrace;
};

/**
 * Whether marks of the construct `[from, to]` stay visible on a surface
 * that hides syntax: never in View, always without a caret, and in Edit
 * only while the caret is inside.
 */
export function caretReveals(
  options: CaretRevealOptions,
  from: number,
  to: number,
): boolean {
  if (!options.showMarks) {
    return false;
  }
  if (options.caret === undefined) {
    return true;
  }
  return caretWithin(options, from, to);
}

/**
 * Whether the caret lies in `[from, to]`, recorded in the options' trace.
 */
export function caretWithin(
  options: Pick<CaretRevealOptions, "caret" | "trace">,
  from: number,
  to: number,
): boolean {
  if (options.caret === undefined) {
    return false;
  }
  return options.trace
    ? options.trace.within(options.caret, from, to)
    : options.caret >= from && options.caret <= to;
}

export type SyntaxRange = { from: number; to: number };

/**
 * Ranges the caret must skip: `fixed` syntax plus every non-empty spec of
 * an atomic kind (hidden marks and replacing widgets).
 */
export function atomicRangesOf<K extends string>(
  specs: ReadonlyArray<{ kind: K; from: number; to: number }>,
  atomicKinds: ReadonlySet<K>,
  fixed: readonly SyntaxRange[] = [],
): SyntaxRange[] {
  const ranges = [...fixed];
  for (const spec of specs) {
    if (atomicKinds.has(spec.kind) && spec.to > spec.from) {
      ranges.push({ from: spec.from, to: spec.to });
    }
  }
  return ranges;
}
