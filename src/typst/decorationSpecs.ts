import { codeBlockSpecs, headingSpecs } from "../markdown/blockDecorations";
import type { DecorationSpec } from "../markdown/decorationSpecs";
import { caretReveals, type CaretRevealOptions } from "../markdown/syntaxReveal";
import type { CellNode, TableCell } from "../markdown/tableCells";
import type { Block, InlineSpan, TypstTableCell, TypstTableGrid } from "./parse";
import { typstImageHref } from "./projectPath";

type TypstDecorationOptions = CaretRevealOptions & {
  source: string;
  /** Absolute project root for root-relative image paths. */
  projectRoot?: string;
};

/**
 * Turns parsed Typst blocks into decoration ranges for edit and view.
 */
export function typstDecorationSpecs(
  blocks: Block[],
  options: TypstDecorationOptions,
): DecorationSpec[] {
  const specs: DecorationSpec[] = [];
  for (const block of blocks) {
    if (block.kind === "codeblock") {
      specs.push(...codeBlockSpecs(block, caretReveals(options, block.from, block.to)));
      continue;
    }
    if (block.kind === "heading") {
      specs.push(...headingSpecs(block, caretReveals(options, block.from, block.to)));
    }
    if (block.kind === "list") {
      specs.push({
        kind: "line-list",
        from: block.from,
        to: block.to,
      });
      specs.push({
        kind: caretReveals(options, block.from, block.to) ? "mark" : "hide",
        from: block.mark.from,
        to: block.mark.to,
      });
    }
    for (const child of block.children) {
      specs.push(...inlineSpecs(child, options));
    }
  }
  return specs;
}

function inlineSpecs(span: InlineSpan, options: TypstDecorationOptions): DecorationSpec[] {
  if (span.kind === "text") {
    return [];
  }
  if (span.kind === "comment" || span.kind === "link" || span.kind === "ref") {
    return [{ kind: span.kind, from: span.from, to: span.to }];
  }
  const show = caretReveals(options, span.from, span.to);
  if (span.kind === "linebreak") {
    return [
      {
        kind: show ? "mark" : "linebreak-widget",
        from: span.from,
        to: span.to,
      },
    ];
  }
  if (span.kind === "smartquote" || span.kind === "symbol") {
    if (show) {
      return [{ kind: "mark", from: span.from, to: span.to }];
    }
    return [
      {
        kind: "glyph-widget",
        from: span.from,
        to: span.to,
        glyph: span.glyph,
      },
    ];
  }
  if (span.kind === "label") {
    const markKind = show ? "mark" : "hide";
    return [
      { kind: markKind, from: span.markOpen.from, to: span.markOpen.to },
      { kind: "label", from: span.markOpen.to, to: span.markClose.from },
      { kind: markKind, from: span.markClose.from, to: span.markClose.to },
    ];
  }
  if (span.kind === "hash") {
    const imageHref =
      span.imageSrc === undefined
        ? undefined
        : typstImageHref(span.imageSrc, options.projectRoot);
    if (!show && imageHref !== undefined) {
      return [
        {
          kind: "image-widget",
          from: span.from,
          to: span.to,
          href: imageHref,
          alt: "",
        },
      ];
    }
    if (!show && span.name === "line") {
      return [{ kind: "hr-widget", from: span.from, to: span.to, opensSource: false }];
    }
    if (!show && span.table) {
      return [tableWidgetSpec(span.from, span.to, span.table, options)];
    }
    const specs: DecorationSpec[] = [
      {
        kind: "hash",
        from: span.code.from,
        to: span.code.to,
      },
    ];
    if (span.contentOpen) {
      specs.push({
        kind: show ? "mark" : "hide",
        from: span.contentOpen.from,
        to: span.contentOpen.to,
      });
    }
    if (!show && span.textStyle && span.contentOpen) {
      const innerTo = span.contentClose?.from ?? span.to;
      if (innerTo > span.contentOpen.to) {
        specs.push({
          kind: span.textStyle,
          from: span.contentOpen.to,
          to: innerTo,
        });
      }
    }
    for (const child of span.children) {
      specs.push(...inlineSpecs(child, options));
    }
    if (span.contentClose) {
      specs.push({
        kind: show ? "mark" : "hide",
        from: span.contentClose.from,
        to: span.contentClose.to,
      });
    }
    return specs;
  }
  const markKind = show ? "mark" : "hide";
  const innerKind = span.kind;
  const specs: DecorationSpec[] = [
    { kind: markKind, from: span.markOpen.from, to: span.markOpen.to },
    {
      kind: innerKind,
      from: span.markOpen.to,
      to: span.markClose.from,
    },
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

function tableWidgetSpec(
  from: number,
  to: number,
  table: TypstTableGrid,
  options: TypstDecorationOptions,
): DecorationSpec {
  const render = (cell: TypstTableCell): TableCell => ({
    nodes: cellNodesFromTypst(options.source, cell.children, from),
    end: Math.max(cell.from + 1, cell.to - 1) - from,
  });
  return {
    kind: "table-widget",
    from,
    to,
    rows: [table.header, ...table.rows].map((row) => row.map(render)),
    opensSource: options.showMarks,
  };
}

function cellNodesFromTypst(source: string, spans: InlineSpan[], base: number): CellNode[] {
  const nodes: CellNode[] = [];
  for (const span of spans) {
    if (span.kind === "text") {
      nodes.push({
        kind: "text",
        text: source.slice(span.from, span.to),
        offset: span.from - base,
      });
      continue;
    }
    if (span.kind === "smartquote" || span.kind === "symbol") {
      nodes.push({ kind: "text", text: span.glyph, offset: span.from - base });
      continue;
    }
    if (span.kind === "linebreak") {
      nodes.push({ kind: "text", text: " ", offset: span.from - base });
      continue;
    }
    if (span.kind === "code") {
      nodes.push({
        kind: "code",
        children: [
          {
            kind: "text",
            text: source.slice(span.markOpen.to, span.markClose.from),
            offset: span.markOpen.to - base,
          },
        ],
      });
      continue;
    }
    if (span.kind === "strong" || span.kind === "em") {
      nodes.push({
        kind: span.kind,
        children: cellNodesFromTypst(source, span.children, base),
      });
      continue;
    }
    if (span.kind === "link") {
      nodes.push({
        kind: "link",
        text: source.slice(span.from, span.to),
        href: span.href,
        offset: span.from - base,
      });
      continue;
    }
    if (span.kind === "hash") {
      const children = cellNodesFromTypst(source, span.children, base);
      if (span.textStyle && children.length) {
        nodes.push({ kind: span.textStyle, children });
      } else {
        nodes.push(...children);
      }
    }
  }
  return nodes;
}
