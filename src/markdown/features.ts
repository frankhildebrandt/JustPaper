export const DEFAULT_MARKDOWN_FEATURES = {
  heading: true,
  strong: true,
  em: true,
  inlineCode: true,
  wiki: true,
  table: true,
  blockquote: true,
  codeblock: true,
  image: true,
  externalImage: false,
  externalLink: true,
  frontmatter: true,
  todo: true,
};

export type MarkdownFeatures = typeof DEFAULT_MARKDOWN_FEATURES;
export type MarkdownFeature = keyof MarkdownFeatures;
