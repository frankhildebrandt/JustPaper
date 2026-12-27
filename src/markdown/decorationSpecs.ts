import { codeBlockSpecs, headingSpecs } from "./blockDecorations";
import { graphicRevealEnd, widgetEnd } from "./graphicNav";
import type { Block, HeadingLevel, InlineSpan, MarkRange } from "./parse";
import { caretReveals, type CaretRevealOptions } from "./syntaxReveal";
import {
  cellNodesFromSpans,
  tableRows,
  type CellNode,
  type TableCell,
} from "./tableCells";

type StyleKind =
  | `line-h${HeadingLevel}`
  | "atx"
  | "mark"
  | "hide"
  | "strong"
  | "em"
  | "code"
  | "wiki"
  | "link"
  | "image"
  | "frontmatter"
  | "fence"
  | "codeblock"
  | "table-pipe"
  | "table-header"
  | "line-todo"
  | "todo-done"
  | "callout-title"
  | "math"
  | "comment"
  | "hash"
  | "label"
  | "ref"
  | "line-list"
  | "linebreak-widget";

type QuotePart = "only" | "first" | "mid" | "last";

export type QuoteContent =
  | { lines: string[] }
  | { calloutType: string; title: string; body: CellNode[][] };

/** Each kind carries exactly the data its renderer needs. */
export type DecorationSpec = MarkRange &
  (
    | { kind: StyleKind }
    | { kind: "line-blockquote"; quotePart: QuotePart; calloutType?: string }
    | { kind: "image-widget"; href: string; alt: string }
    | { kind: "todo-widget"; checked: boolean }
    | { kind: "table-widget"; rows: TableCell[][]; opensSource: boolean }
    | {
        kind: "code-widget";
        language: string;
        body: string;
        bodyFrom: number;
        opensSource: boolean;
      }
    | { kind: "hr-widget"; opensSource: boolean }
    | { kind: "glyph-widget"; glyph: string }
    | { kind: "quote-widget"; content: QuoteContent }
  );

export type DecorationKind = DecorationSpec["kind"];

type DecorationOptions = CaretRevealOptions & {
  graphic: boolean;
  source: string;
};

/**
 * Turns parsed blocks into decoration ranges.
 * Grafisch off keeps markup visible with inner styles; Grafisch on hides marks
 * (except at the caret in edit) and may replace blocks with widgets.
 */
export function decorationSpecs(
  blocks: Block[],
  options: DecorationOptions,
): DecorationSpec[] {
  const { source, graphic, showMarks } = options;
  const specs: DecorationSpec[] = [];
  for (const block of blocks) {
    if (block.kind === "frontmatter") {
      specs.push({
        kind: marksShown(options, block.from, block.to)
          ? "frontmatter"
          : "hide",
        from: block.from,
        to: block.to,
      });
      continue;
    }
    if (block.kind === "hr") {
      if (marksShown(options, block.from, block.to)) {
        specs.push({ kind: "mark", from: block.from, to: block.to });
      } else {
        specs.push({
          kind: "hr-widget",
          from: block.from,
          to: widgetEnd(source, block),
          opensSource: showMarks,
        });
      }
      continue;
    }
    if (block.kind === "codeblock") {
      if (graphicBlock(options, block)) {
        specs.push({
          kind: "code-widget",
          from: block.from,
          to: widgetEnd(source, block),
          language: block.language,
          body: source.slice(block.open.to, block.close?.from ?? block.to),
          bodyFrom: block.open.to,
          opensSource: showMarks,
        });
      } else {
        specs.push(...codeBlockSpecs(block, true));
      }
      continue;
    }
    if (block.kind === "blockquote") {
      if (graphic && !showMarks) {
        const callout = block.callout;
        specs.push({
          kind: "quote-widget",
          from: block.from,
          to: widgetEnd(source, block),
          content: callout
            ? {
                calloutType: callout.type,
                title: callout.title ?? calloutTitle(callout.type),
                body: block.lines
                  .slice(1)
                  .map((line) =>
                    cellNodesFromSpans(source, line.children, block.from),
                  ),
              }
            : {
                lines: block.lines.map((line) =>
                  source.slice(line.mark.to, line.to),
                ),
              },
        });
        continue;
      }
      const markKind = marksShown(options, block.from, block.to)
        ? "mark"
        : "hide";
      for (let index = 0; index < block.lines.length; index += 1) {
        const line = block.lines[index];
        specs.push({
          kind: "line-blockquote",
          from: line.from,
          to: line.to,
          quotePart: quotePartAt(index, block.lines.length),
          ...(block.callout ? { calloutType: block.callout.type } : {}),
        });
        specs.push({
          kind: markKind,
          from: line.mark.from,
          to: line.mark.to,
        });
        for (const child of line.children) {
          specs.push(...inlineSpecs(child, options));
        }
      }
      if (block.callout) {
        specs.push({
          kind: markKind,
          from: block.callout.marker.from,
          to: block.callout.marker.to,
        });
        if (block.callout.titleRange) {
          specs.push({
            kind: "callout-title",
            from: block.callout.titleRange.from,
            to: block.callout.titleRange.to,
          });
        }
      }
      continue;
    }
    if (block.kind === "table") {
      if (graphicBlock(options, block)) {
        specs.push({
          kind: "table-widget",
          from: block.from,
          to: widgetEnd(source, block),
          rows: tableRows(source, block),
          opensSource: showMarks,
        });
        continue;
      }
      for (const pipe of block.pipes) {
        specs.push({ kind: "table-pipe", ...pipe });
      }
      for (const cell of block.headerCells) {
        if (cell.to > cell.from) specs.push({ kind: "table-header", ...cell });
      }
      for (const row of block.cells) {
        for (const cell of row) {
          for (const span of cell.children)
            specs.push(...inlineSpecs(span, options));
        }
      }
      continue;
    }
    if (block.kind === "todo") {
      specs.push({
        kind: "line-todo",
        from: block.from,
        to: block.to,
      });
      specs.push({
        kind: marksShown(options, block.from, block.to) ? "mark" : "hide",
        from: block.listMark.from,
        to: block.listMark.to,
      });
      specs.push({
        kind: "todo-widget",
        from: block.box.from,
        to: block.box.to,
        checked: block.checked,
      });
      if (block.checked && block.to > block.contentFrom) {
        specs.push({
          kind: "todo-done",
          from: block.contentFrom,
          to: block.to,
        });
      }
      for (const child of block.children) {
        specs.push(...inlineSpecs(child, options));
      }
      continue;
    }
    if (block.kind === "heading") {
      specs.push(
        ...headingSpecs(block, marksShown(options, block.from, block.to)),
      );
    }
    for (const child of block.children) {
      specs.push(...inlineSpecs(child, options));
    }
  }
  return specs;
}

/**
 * Returns task-box ranges so the caret skips the checkbox widget.
 */
export function todoBoxRanges(blocks: Block[]): { from: number; to: number }[] {
  const ranges: { from: number; to: number }[] = [];
  for (const block of blocks) {
    if (block.kind === "todo") {
      ranges.push({ from: block.box.from, to: block.box.to });
    }
  }
  return ranges;
}

function graphicBlock(options: DecorationOptions, block: MarkRange): boolean {
  return (
    options.graphic &&
    !caretReveals(options, block.from, graphicRevealEnd(options.source, block))
  );
}

/**
 * Whether syntax marks stay in the document. Grafisch off always shows them;
 * Grafisch on hides in view, and in edit except while the caret is inside.
 */
function marksShown(
  options: DecorationOptions,
  from: number,
  to: number,
): boolean {
  return !options.graphic || caretReveals(options, from, to);
}

function calloutTitle(type: string): string {
  return type[0].toUpperCase() + type.slice(1);
}

/**
 * Which edge of a multi-line quote/callout this line sits on.
 */
function quotePartAt(index: number, lineCount: number): QuotePart {
  if (lineCount <= 1) {
    return "only";
  }
  if (index === 0) {
    return "first";
  }
  if (index === lineCount - 1) {
    return "last";
  }
  return "mid";
}

function inlineSpecs(
  span: InlineSpan,
  options: DecorationOptions,
): DecorationSpec[] {
  if (span.kind === "text") {
    return [];
  }
  const show = marksShown(options, span.from, span.to);
  if (span.kind === "wiki") {
    const markKind = show ? "mark" : "hide";
    const specs: DecorationSpec[] = [
      { kind: markKind, from: span.markOpen.from, to: span.markOpen.to },
    ];
    if (span.suppress && !show) {
      specs.push({
        kind: "hide",
        from: span.suppress.from,
        to: span.suppress.to,
      });
    }
    specs.push({
      kind: "wiki",
      from: span.label.from,
      to: span.label.to,
    });
    specs.push({
      kind: markKind,
      from: span.markClose.from,
      to: span.markClose.to,
    });
    return specs;
  }
  if (span.kind === "image" && !show) {
    return [
      {
        kind: "image-widget",
        from: span.from,
        to: span.to,
        href: span.href,
        alt: span.alt,
      },
    ];
  }
  const inner: DecorationSpec = {
    kind: span.kind,
    from: span.markOpen.to,
    to: span.markClose.from,
  };
  const markKind = show ? "mark" : "hide";
  const specs: DecorationSpec[] = [
    { kind: markKind, from: span.markOpen.from, to: span.markOpen.to },
    inner,
  ];
  if (span.kind === "strong" || span.kind === "em") {
    for (const child of span.children) {
      specs.push(...inlineSpecs(child, options));
    }
  }
  specs.push({
    kind: markKind,
    from: span.markClose.from,
    to: span.markClose.to,
  });
  return specs;
}
