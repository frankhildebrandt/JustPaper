import { StateField, type EditorState, type Transaction } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import { backendFor } from "./backendFor";
import {
  assetBaseField,
  DECORATION_EFFECTS,
  featuresField,
  pointerSelectingField,
  setPointerSelecting,
  showMarksField,
} from "./editorFields";
import { allowCaretReveal } from "./revealTiming";
import { specToRanges } from "./specDecorations";
import { RevealTrace, type SyntaxRange } from "./syntaxReveal";

type SyntaxDecorations = {
  decorations: DecorationSet;
  /** Ranges the caret skips (hidden marks, prefixes, replacing widgets). */
  atomic: DecorationSet;
  /** The caret the pass was built for and the questions it asked about it. */
  caret: number;
  trace: RevealTrace;
};

const atomicMark = Decoration.mark({});

/**
 * Syntax decorations and caret-atomic ranges from one decoration pass per
 * document version and caret reveal state. A caret move rebuilds only when
 * it enters or leaves a construct the pass asked about.
 */
export const syntaxDecorations = StateField.define<SyntaxDecorations>({
  create: (state) => buildDecorations(state),
  update(current, transaction) {
    if (needsRebuild(transaction)) {
      return buildDecorations(transaction.state);
    }
    const head = transaction.state.selection.main.head;
    if (followsCaret(transaction) && !current.trace.agrees(current.caret, head)) {
      return buildDecorations(transaction.state);
    }
    return current;
  },
  provide: (field) => [
    EditorView.decorations.from(field, (value) => value.decorations),
    EditorView.atomicRanges.of((view) => view.state.field(field).atomic),
  ],
});

function needsRebuild(transaction: Transaction): boolean {
  return (
    transaction.docChanged ||
    transaction.effects.some((effect) =>
      DECORATION_EFFECTS.some((type) => effect.is(type)),
    )
  );
}

/**
 * Whether reveal should catch up with the caret: on a selection change
 * outside a pointer gesture, and once a pointer gesture ends.
 */
function followsCaret(transaction: Transaction): boolean {
  const state = transaction.state;
  const gestureEnded = transaction.effects.some(
    (effect) => effect.is(setPointerSelecting) && effect.value === false,
  );
  const revealAllowed = allowCaretReveal(
    state.field(showMarksField),
    state.field(pointerSelectingField),
  );
  return gestureEnded || (transaction.selection !== undefined && revealAllowed);
}

function buildDecorations(state: EditorState): SyntaxDecorations {
  const caret = state.selection.main.head;
  const trace = new RevealTrace();
  const pass = backendFor(state).decorate(state, caret, trace);
  const context = {
    assetBase: state.field(assetBaseField).dir,
    features: state.field(featuresField),
    editable: state.field(showMarksField),
  };
  return {
    decorations: Decoration.set(
      pass.specs.flatMap((spec) => specToRanges(spec, context)),
      true,
    ),
    atomic: atomicSet(pass.atomic),
    caret,
    trace,
  };
}

function atomicSet(ranges: readonly SyntaxRange[]): DecorationSet {
  return Decoration.set(
    ranges
      .filter((range) => range.to > range.from)
      .map((range) => atomicMark.range(range.from, range.to)),
    true,
  );
}
