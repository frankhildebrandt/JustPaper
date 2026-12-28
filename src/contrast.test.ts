import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const LEAST_CONTRAST = 4.5;
const ACCENTS = ["blue", "orange", "red", "pink", "green"];

type Color = number[];

const css = readFileSync("src/paper.css", "utf8");
const markdownCss = readFileSync("src/markdown.css", "utf8");
const light = css.slice(css.indexOf(":root {"), css.indexOf("}"));
const dark = css.slice(css.indexOf('[data-theme="dark"] {'));

function rgb(hex: string): Color {
  return [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16));
}

function hex(block: string, name: string): Color {
  return rgb(new RegExp(`--${name}: #(\\w{6});`).exec(block)![1]);
}

/** The text color that the rule of `selector` sets. */
function textColor(sheet: string, selector: string): string {
  return new RegExp(`\\n\\${selector} \\{[^}]*\\n  color: ([^;]+);`).exec(sheet)![1];
}

/** How much of the first color `--name` mixes in. */
function share(name: string): number {
  return Number(new RegExp(`--${name}: color-mix\\(in srgb, var\\(--\\w+\\) (\\d+)%`).exec(css)![1]) / 100;
}

const mix = (a: Color, b: Color, part: number): Color => a.map((value, at) => value * part + b[at] * (1 - part));

function luminance(color: Color): number {
  const [red, green, blue] = color.map((value) => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(text: Color, ground: Color): number {
  const [darker, lighter] = [luminance(text), luminance(ground)].sort((a, b) => a - b);
  return (lighter + 0.05) / (darker + 0.05);
}

const THEMES = [
  { theme: "light", block: light },
  { theme: "dark", block: dark },
];

it.each(THEMES)("keeps small print and accents readable on $theme paper", ({ block }) => {
  const paper = hex(block, "paper");
  const ink = hex(block, "ink");
  const segment = mix(ink, paper, 0.06);
  expect(contrast(mix(ink, segment, share("ink-soft")), segment)).toBeGreaterThan(LEAST_CONTRAST);
  for (const name of ACCENTS) {
    const accent = hex(block, `accent-${name}`);
    const tinted = mix(accent, paper, 0.16);
    expect(contrast(mix(ink, tinted, share("ink-soft")), tinted)).toBeGreaterThan(LEAST_CONTRAST);
    expect(contrast(mix(accent, ink, share("accent-text")), tinted)).toBeGreaterThan(LEAST_CONTRAST);
  }
});

it.each(THEMES)("keeps the titles of all callouts readable on $theme paper", ({ block }) => {
  const paper = hex(block, "paper");
  const ink = hex(block, "ink");
  const part = Number(/(\d+)%/.exec(textColor(markdownCss, ".md-callout-title"))?.[1] ?? 100) / 100;
  const own = [...markdownCss.matchAll(/--callout-color: #(\w{6});/g)].map(([, value]) => rgb(value));
  const quote = mix(ink, paper, 0.55);
  expect(own).toHaveLength(6);
  for (const color of [...own, quote, ...ACCENTS.map((name) => hex(block, `accent-${name}`))]) {
    expect(contrast(mix(color, ink, part), mix(color, paper, 0.12))).toBeGreaterThan(LEAST_CONTRAST);
  }
});

it("writes tags in the accent that is readable on a picked row", () => {
  expect(textColor(css, ".tag-badge")).toBe("var(--accent-text)");
});

it("uses the pale ink for no text but the one out of focus", () => {
  const files = ["settingsPage", "palette", "textPanel", "wordPanel", "assistant", "startHint", "statusBar", "search"];
  for (const file of files) {
    expect(readFileSync(`src/${file}.css`, "utf8")).not.toContain("--ink-muted");
  }
});
