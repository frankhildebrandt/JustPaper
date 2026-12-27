import { EditorView } from "@codemirror/view";

/** As specific as CodeMirror's own rule, whose light color hides text on dark paper. */
const FOCUSED_SELECTION =
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground";

/**
 * Paper look: inherited font, transparent page, quiet gutters, heading line metrics from
 * CSS variables, and the accent caret and selection.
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
  ".cm-line.md-h1": {
    position: "relative",
    fontSize: "var(--md-h1-font)",
    fontWeight: "700",
    lineHeight: "var(--md-h1-line)",
    paddingTop: "var(--md-h1-before)",
    paddingBottom: "var(--md-h1-after)",
  },
  ".cm-line.md-h2": {
    position: "relative",
    fontSize: "var(--md-h2-font)",
    fontWeight: "700",
    lineHeight: "var(--md-h2-line)",
    paddingTop: "var(--md-h2-before)",
    paddingBottom: "var(--md-h2-after)",
  },
  ".cm-line.md-h3": {
    position: "relative",
    fontSize: "var(--md-h3-font)",
    fontWeight: "700",
    lineHeight: "var(--md-h3-line)",
    paddingTop: "var(--md-h3-before)",
    paddingBottom: "var(--md-h3-after)",
  },
  ".cm-line.md-h4": {
    position: "relative",
    fontSize: "var(--md-h4-font)",
    fontWeight: "700",
    lineHeight: "var(--md-h4-line)",
    paddingTop: "var(--md-h4-before)",
    paddingBottom: "var(--md-h4-after)",
  },
  ".cm-line.md-h5": {
    position: "relative",
    fontSize: "var(--md-h5-font)",
    fontWeight: "700",
    lineHeight: "var(--md-h5-line)",
    paddingTop: "var(--md-h5-before)",
    paddingBottom: "var(--md-h5-after)",
  },
  ".cm-line.md-h6": {
    position: "relative",
    fontSize: "var(--md-h6-font)",
    fontWeight: "700",
    lineHeight: "var(--md-h6-line)",
    paddingTop: "var(--md-h6-before)",
    paddingBottom: "var(--md-h6-after)",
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
