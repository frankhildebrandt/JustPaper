import { Prec, type Extension } from "@codemirror/state";
import { Decoration, EditorView } from "@codemirror/view";

const TEXT = Decoration.mark({ class: "innermost-text" });

/**
 * Wraps all text in an element without lines of its own, inside every other
 * mark. Where WebKit finds an error, `::spelling-error` replaces the lines of
 * the element that holds the text, while those of the elements around it stay.
 */
export function innermostText(): Extension {
  return Prec.highest(
    EditorView.decorations.of(({ state: { doc } }) =>
      doc.length > 0 ? Decoration.set(TEXT.range(0, doc.length)) : Decoration.none,
    ),
  );
}
