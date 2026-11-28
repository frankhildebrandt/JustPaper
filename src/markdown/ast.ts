export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export type MarkRange = {
  from: number;
  to: number;
};

export type TextSpan = {
  kind: "text";
  from: number;
  to: number;
};

export type MarkedSpan = {
  kind: "strong" | "em" | "code";
  from: number;
  to: number;
  markOpen: MarkRange;
  markClose: MarkRange;
  children: InlineSpan[];
};

export type WikiSpan = {
  kind: "wiki";
  from: number;
  to: number;
  target: string;
  alias: string | undefined;
  markOpen: MarkRange;
  markClose: MarkRange;
  label: MarkRange;
  suppress: MarkRange | undefined;
};

export type LinkSpan = {
  kind: "link" | "image";
  from: number;
  to: number;
  href: string;
  alt: string;
  markOpen: MarkRange;
  markClose: MarkRange;
  label: MarkRange;
  dest: MarkRange;
};

export type InlineSpan = TextSpan | MarkedSpan | WikiSpan | LinkSpan;

export type ParagraphBlock = {
  kind: "paragraph";
  from: number;
  to: number;
  children: InlineSpan[];
};

export type HeadingBlock = {
  kind: "heading";
  level: HeadingLevel;
  from: number;
  to: number;
  atxFrom: number;
  atxTo: number;
  children: InlineSpan[];
};

export type FrontmatterBlock = {
  kind: "frontmatter";
  from: number;
  to: number;
};

export type QuoteLine = {
  from: number;
  to: number;
  mark: MarkRange;
  children: InlineSpan[];
};

export type BlockquoteBlock = {
  kind: "blockquote";
  from: number;
  to: number;
  lines: QuoteLine[];
  callout:
    | {
        type: string;
        title: string | undefined;
        marker: MarkRange;
        titleRange: MarkRange | undefined;
      }
    | undefined;
};

export type CodeblockBlock = {
  kind: "codeblock";
  from: number;
  to: number;
  open: MarkRange;
  close: MarkRange | undefined;
  language: string;
};

export type TableBlock = {
  kind: "table";
  from: number;
  to: number;
  header: MarkRange;
  delimiter: MarkRange;
  rows: MarkRange[];
  pipes: MarkRange[];
  headerCells: MarkRange[];
  /** Inline content of each trimmed cell: header row first, then body rows. */
  cells: InlineSpan[][][];
};

export type TodoBlock = {
  kind: "todo";
  from: number;
  to: number;
  listMark: MarkRange;
  box: MarkRange;
  checked: boolean;
  contentFrom: number;
  children: InlineSpan[];
};

export type HrBlock = {
  kind: "hr";
  from: number;
  to: number;
};

export type Block =
  | ParagraphBlock
  | HeadingBlock
  | FrontmatterBlock
  | BlockquoteBlock
  | CodeblockBlock
  | TableBlock
  | TodoBlock
  | HrBlock;
