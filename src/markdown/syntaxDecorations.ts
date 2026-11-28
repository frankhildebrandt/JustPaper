import { StateField, type EditorState, type Transaction } from "@codemirror/state";
import { Decoration, EditorView } from "@codemirror/view";
import { backendFor } from "./backendFor";
import {
  assetBaseField,
  DECORATION_EFFECTS,
  featuresField,
  pointerSelectingField,
  setPointerSelecting,
  showMarksField,
} from "./editorFields";
import type { SyntaxPass } from "./languageBackend";
import {
  buildRegions,
  updateRegions,
  type PassRanges,
  type RegionDecorations,
} from "./regionDecorations";
import { allowCaretReveal } from "./revealTiming";
import { specToRanges } from "./specDecorations";

const atomicMark = Decoration.mark({});

/**
 * Syntax decorations and caret-atomic ranges, built per backend region. An
 * edit rebuilds only the regions it re-parsed; a caret move rebuilds only
 * regions whose reveal answers it changes. Everything else is mapped.
 */
export const syntaxDecorations = StateField.define<RegionDecorations>({
  create: (state) => buildRegions(regionsOf(state), head(state), passRanges(state)),
  update(current, transaction) {
    const state = transaction.state;
    if (needsFullRebuild(transaction)) {
      return buildRegions(regionsOf(state), head(state), passRanges(state));
    }
    if (!transaction.docChanged && !followsCaret(transaction)) {
      return current;
    }
    return updateRegions(
      current,
      regionsOf(state),
      head(state),
      transaction.docChanged ? transaction.changes : undefined,
      passRanges(state),
    );
  },
  provide: (field) => [
    EditorView.decorations.from(field, (value) => value.decorations),
    EditorView.atomicRanges.of((view) => view.state.field(field).atomic),
  ],
});

/** Decoration regions of the language backend for `state`. */
function regionsOf(state: EditorState) {
  return backendFor(state).regions(state);
}

/** The main caret. */
function head(state: EditorState): number {
  return state.selection.main.head;
}

/** Surface, feature, language or asset changes invalidate every region. */
function needsFullRebuild(transaction: Transaction): boolean {
  return transaction.effects.some((effect) =>
    DECORATION_EFFECTS.some((type) => effect.is(type)),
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

/**
 * Converts a decoration pass of `state` into decoration and atomic ranges.
 */
function passRanges(state: EditorState): PassRanges {
  const context = {
    assetBase: state.field(assetBaseField).dir,
    features: state.field(featuresField),
    editable: state.field(showMarksField),
  };
  return (pass: SyntaxPass) => ({
    decorations: pass.specs.flatMap((spec) => specToRanges(spec, context)),
    atomic: pass.atomic
      .filter((range) => range.to > range.from)
      .map((range) => atomicMark.range(range.from, range.to)),
  });
}
