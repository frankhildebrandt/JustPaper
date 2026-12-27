import type { HeadingLevel } from "./parse";

type HeadingStyle = {
  fontEm: number;
  marginBeforeEm: number;
  marginAfterEm: number;
};

const BODY_LINE_HEIGHT = 1.55;

const STYLES: Record<HeadingLevel, HeadingStyle> = {
  1: { fontEm: 1.45, marginBeforeEm: 0.3, marginAfterEm: 0.1 },
  2: { fontEm: 1.3, marginBeforeEm: 0.25, marginAfterEm: 0.08 },
  3: { fontEm: 1.18, marginBeforeEm: 0.2, marginAfterEm: 0.08 },
  4: { fontEm: 1.1, marginBeforeEm: 0.15, marginAfterEm: 0.06 },
  5: { fontEm: 1.05, marginBeforeEm: 0.12, marginAfterEm: 0.05 },
  6: { fontEm: 1, marginBeforeEm: 0.12, marginAfterEm: 0.05 },
};

/**
 * Writes heading type-scale CSS variables onto an element.
 */
export function applyHeadingCssVars(element: HTMLElement): void {
  for (const [level, style] of Object.entries(STYLES)) {
    element.style.setProperty(`--md-h${level}-font`, `${style.fontEm}em`);
    element.style.setProperty(`--md-h${level}-line`, String(BODY_LINE_HEIGHT / style.fontEm));
    element.style.setProperty(`--md-h${level}-before`, `${style.marginBeforeEm}em`);
    element.style.setProperty(`--md-h${level}-after`, `${style.marginAfterEm}em`);
  }
}
