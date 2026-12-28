import { EditorView } from "@codemirror/view";

/** As specific as CodeMirror's own rule, whose light color hides text on dark paper. */
const FOCUSED_SELECTION =
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground";

/**
 * Paper look: inherited font, transparent page, quiet gutters, and the accent
 * caret and selection. Headings are styled in markdown.css.
 */
export const paperTheme = EditorView.theme({
  "&": {
    height: "100%",
    background: "transparent",
    color: "var(--ink)",
    fontFamily: "inherit",
    fontSize: "inherit",
    lineHeight: "inherit",
  },
  "&.cm-focused": {
    outline: "none",
  },
  ".cm-scroller": {
    height: "100%",
    overflowX: "hidden",
    overflowY: "auto",
    fontFamily: "inherit",
    fontSize: "inherit",
    lineHeight: "inherit",
    paddingInline: "var(--margin-x)",
  },
  ".cm-content": {
    padding: "0",
    caretColor: "var(--accent)",
    fontFamily: "inherit",
    fontSize: "inherit",
    lineHeight: "inherit",
    whiteSpace: "pre-wrap",
  },
  ".cm-line": {
    padding: "0",
  },
  ".cm-gutters": {
    border: "none",
    background: "transparent",
    color: "color-mix(in srgb, var(--ink) 38%, transparent)",
  },
  ".cm-lineNumbers .cm-gutterElement": {
    minWidth: "3ch",
    padding: "0 1.6ch 0 0",
  },
  ".cm-activeLineGutter": {
    background: "transparent",
    color: "var(--ink)",
  },
  ".cm-activeLine": {
    background: "color-mix(in srgb, var(--ink) 4%, transparent)",
  },
  "&.cm-focused .cm-matchingBracket": {
    background: "color-mix(in srgb, var(--accent) 24%, transparent)",
  },
  "&.cm-focused .cm-nonmatchingBracket": {
    background: "color-mix(in srgb, var(--accent-red) 24%, transparent)",
  },
  ".cm-cursor, .cm-dropCursor": {
    borderLeft: "3.5px solid var(--accent)",
  },
  "&.cm-focused > .cm-scroller > .cm-cursorLayer": {
    animationTimingFunction: "ease-in-out",
  },
  "@keyframes cm-blink": {
    "0%": { opacity: "1" },
    "50%": { opacity: "0.28" },
    "100%": { opacity: "1" },
  },
  "@keyframes cm-blink2": {
    "0%": { opacity: "1" },
    "50%": { opacity: "0.28" },
    "100%": { opacity: "1" },
  },
  [`${FOCUSED_SELECTION}, .cm-selectionBackground`]: {
    background: "color-mix(in srgb, var(--accent) 30%, transparent)",
  },
});
