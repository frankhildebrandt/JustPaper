export const DEFAULT_TYPST_FEATURES = {
  heading: true,
  strong: true,
  em: true,
  inlineCode: true,
  math: true,
  link: true,
  label: true,
  ref: true,
  list: true,
  codeblock: true,
  hash: true,
  comment: true,
  linebreak: true,
  smartquote: true,
  symbols: true,
};

export type TypstFeatures = typeof DEFAULT_TYPST_FEATURES;
export type TypstFeature = keyof TypstFeatures;
