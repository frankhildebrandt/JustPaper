import type { Range } from "@codemirror/state";
import { Decoration } from "@codemirror/view";
import { convertFileSrc } from "@tauri-apps/api/core";
import type { DecorationSpec } from "./decorationSpecs";
import type { MarkdownFeatures } from "./features";
import { CodeWidget, HrWidget, QuoteWidget, TableWidget } from "./graphicWidgets";
import { resolveImageSrc } from "./imageSrc";
import {
  GlyphWidget,
  ImageWidget,
  LinebreakWidget,
  TodoWidget,
} from "./inlineWidgets";

const hiddenSyntax = Decoration.replace({});
const lineDecorations = new Map<string, Decoration>();
const markDecorations = new Map<string, Decoration>();

/** Shared line decoration per class, so rebuilds allocate only ranges. */
function lineDecoration(className: string): Decoration {
  return memoized(lineDecorations, className, () =>
    Decoration.line({ class: className }),
  );
}

/** Shared mark decoration per class, so rebuilds allocate only ranges. */
function markDecoration(className: string): Decoration {
  return memoized(markDecorations, className, () =>
    Decoration.mark({ class: className }),
  );
}

/** Returns the cached decoration for `key`, building it on first use. */
function memoized(
  cache: Map<string, Decoration>,
  key: string,
  build: () => Decoration,
): Decoration {
  let decoration = cache.get(key);
  if (!decoration) {
    decoration = build();
    cache.set(key, decoration);
  }
  return decoration;
}

/** Editor state that widgets need beyond the spec itself. */
export type WidgetContext = {
  assetBase: string | null;
  features: MarkdownFeatures;
  editable: boolean;
};

/**
 * Turns one decoration spec into CodeMirror line, mark, replace and widget
 * decorations.
 */
export function specToRanges(
  spec: DecorationSpec,
  context: WidgetContext,
): Range<Decoration>[] {
  if (spec.kind.startsWith("line-h")) {
    const className = `md-h${spec.kind.slice("line-h".length)}`;
    return [lineDecoration(className).range(spec.from)];
  }
  if (spec.kind === "line-blockquote") {
    const callout =
      spec.calloutType !== undefined
        ? ` md-callout md-callout-${spec.calloutType}`
        : "";
    const part =
      spec.quotePart !== undefined ? ` md-quote-${spec.quotePart}` : "";
    return [
      lineDecoration(`md-blockquote${callout}${part}`).range(
        spec.from,
      ),
    ];
  }
  if (spec.kind === "line-todo") {
    return [lineDecoration("md-todo").range(spec.from)];
  }
  if (spec.kind === "line-list") {
    return [lineDecoration("md-list").range(spec.from)];
  }
  if (spec.from >= spec.to) {
    return [];
  }
  if (spec.kind === "todo-widget") {
    return [
      Decoration.replace({
        widget: new TodoWidget(spec.checked === true, context.editable),
      }).range(spec.from, spec.to),
    ];
  }
  if (spec.kind === "image-widget") {
    return [
      Decoration.replace({
        widget: new ImageWidget(
          displayImageSrc(
            spec.href ?? "",
            context.assetBase,
            context.features.externalImage,
          ),
          spec.alt ?? "",
        ),
      }).range(spec.from, spec.to),
    ];
  }
  if (spec.kind === "table-widget") {
    return [
      Decoration.replace({
        widget: new TableWidget(
          spec.header ?? [],
          spec.rows ?? [],
          spec.cellPositions ?? [],
          spec.from,
          spec.opensSource === true,
          context.features,
        ),
        block: true,
      }).range(spec.from, spec.to),
    ];
  }
  if (spec.kind === "code-widget") {
    return [
      Decoration.replace({
        widget: new CodeWidget(
          spec.language ?? "",
          spec.body ?? "",
          spec.opensSource === true,
          spec.bodyFrom ?? spec.from,
          spec.from,
        ),
        block: true,
      }).range(spec.from, spec.to),
    ];
  }
  if (spec.kind === "quote-widget") {
    return [
      Decoration.replace({
        widget: new QuoteWidget(
          spec.lines ?? [],
          spec.calloutType,
          spec.calloutTitle,
          spec.bodyNodes ?? [],
        ),
        block: true,
      }).range(spec.from, spec.to),
    ];
  }
  if (spec.kind === "hr-widget") {
    return [
      Decoration.replace({
        widget: new HrWidget(spec.opensSource === true),
        block: true,
      }).range(spec.from, spec.to),
    ];
  }
  if (spec.kind === "linebreak-widget") {
    return [
      Decoration.replace({
        widget: new LinebreakWidget(),
      }).range(spec.from, spec.to),
    ];
  }
  if (spec.kind === "glyph-widget") {
    return [
      Decoration.replace({
        widget: new GlyphWidget(spec.glyph ?? ""),
      }).range(spec.from, spec.to),
    ];
  }
  if (spec.kind === "hide") {
    return [hiddenSyntax.range(spec.from, spec.to)];
  }
  if (spec.kind === "atx") {
    return [markDecoration("md-atx").range(spec.from, spec.to)];
  }
  if (spec.kind === "mark") {
    return [markDecoration("md-mark").range(spec.from, spec.to)];
  }
  return [
    markDecoration(`md-${spec.kind}`).range(spec.from, spec.to),
  ];
}

/**
 * Image source the webview can load: http(s) as is, local files through
 * the Tauri asset protocol.
 */
function displayImageSrc(
  href: string,
  assetBase: string | null,
  allowExternal: boolean,
): string | undefined {
  const resolved = resolveImageSrc(href, assetBase, allowExternal);
  if (!resolved) {
    return undefined;
  }
  if (resolved.startsWith("https://") || resolved.startsWith("http://")) {
    return resolved;
  }
  if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
    return convertFileSrc(resolved);
  }
  return resolved;
}
