import { StateEffect, StateField, type StateEffectType } from "@codemirror/state";
import type { DocumentKind } from "../documentKind";
import type { HighlightMode } from "../highlightMode";
import type { StyleChecks } from "../writing/styleMarks";

/**
 * Folders that relative and project-absolute (`/…`) asset paths resolve against.
 */
type AssetBase = { dir: string | null; projectRoot: string | null };

/** Which marks the writing aids draw. */
export type WritingAids = StyleChecks & { syllables: boolean };

/**
 * A state field that holds the value of the latest `effect` in a transaction.
 */
function effectField<T>(
  effect: StateEffectType<T>,
  initial: T,
): StateField<T> {
  return StateField.define<T>({
    create: () => initial,
    update(value, transaction): T {
      for (const entry of transaction.effects) {
        if (entry.is(effect)) {
          return entry.value;
        }
      }
      return value;
    },
  });
}

export const setShowMarks = StateEffect.define<boolean>();
export const setPointerSelecting = StateEffect.define<boolean>();
export const setExternalImagesEffect = StateEffect.define<boolean>();
export const setAssetBaseEffect = StateEffect.define<AssetBase>();
export const setGraphicEffect = StateEffect.define<boolean>();
export const setKindEffect = StateEffect.define<DocumentKind>();
export const setFormattedEffect = StateEffect.define<boolean>();
export const setHighlightModeEffect = StateEffect.define<HighlightMode>();

export const setWritingAidsEffect = StateEffect.define<WritingAids>();

/** Editing (marks shown at the caret) versus reading. */
export const showMarksField = effectField(setShowMarks, true);
/** True while CodeMirror owns a pointer selection gesture. */
export const pointerSelectingField = effectField(setPointerSelecting, false);
/** Whether images from the web load; off, so opening a file contacts nobody. */
export const externalImagesField = effectField(setExternalImagesEffect, false);
export const assetBaseField = effectField<AssetBase>(setAssetBaseEffect, {
  dir: null,
  projectRoot: null,
});
/** Grafisch mode: render tables, code, quotes and rules as widgets. */
export const graphicField = effectField(setGraphicEffect, false);
export const kindField = effectField<DocumentKind>(setKindEffect, "markdown");
/** Styled text versus the raw Markdown or Typst source. */
export const formattedField = effectField(setFormattedEffect, true);
export const highlightModeField = effectField<HighlightMode>(
  setHighlightModeEffect,
  "none",
);

export const writingAidsField = effectField<WritingAids>(setWritingAidsEffect, {
  fillerWords: false,
  repeatedWords: false,
  longSentences: false,
  syllables: false,
});

/** Effects after which syntax decorations must be rebuilt. */
export const DECORATION_EFFECTS: readonly StateEffectType<unknown>[] = [
  setShowMarks,
  setExternalImagesEffect,
  setAssetBaseEffect,
  setGraphicEffect,
  setKindEffect,
  setFormattedEffect,
];
