import { EditorView, WidgetType } from "@codemirror/view";
import { codeCard } from "./codeCard";
import { renderedCells } from "./cellClick";
import type { QuoteContent } from "./decorationSpecs";
import { graphicSelection } from "./graphicNav";
import type { CellNode, TableCell } from "./tableCells";
import { sourcePosFromCodeClick, sourcePosFromTablePoint } from "./visualPos";
import { bindLinkFollow, followHrefAt, linkElement } from "./widgetLinks";

/**
 * Links follow on Cmd/Ctrl-click. Other clicks in Edit reveal the source at
 * the clicked character, relative to the table's current document position.
 */
export class TableWidget extends WidgetType {
  constructor(
    readonly rows: TableCell[][],
    readonly opensSource: boolean,
  ) {
    super();
  }

  eq(other: TableWidget): boolean {
    return (
      this.opensSource === other.opensSource && sameData(this.rows, other.rows)
    );
  }

  toDOM(view: EditorView): HTMLElement {
    const wrap = document.createElement("div");
    wrap.className = this.opensSource
      ? "md-table-wrap is-editable"
      : "md-table-wrap";
    const table = document.createElement("table");
    table.className = "md-table-graphic";
    const thead = document.createElement("thead");
    const [header = [], ...rows] = this.rows;
    thead.append(rowEl("th", header));
    table.append(thead);
    const tbody = document.createElement("tbody");
    for (const row of rows) {
      tbody.append(rowEl("td", row));
    }
    table.append(tbody);
    wrap.append(table);
    bindLinkFollow(wrap);
    if (this.opensSource) {
      bindOpenSource(wrap, view, (event) => {
        const base = view.posAtDOM(wrap);
        return (
          sourcePosFromTablePoint(base, wrap, event.clientX, event.clientY) ??
          base
        );
      });
    }
    return wrap;
  }

  ignoreEvent(event: Event): boolean {
    return shouldIgnoreGraphicEvent(event, this.opensSource);
  }
}

/**
 * Renders a fenced code block as a numbered card. In Edit a click opens source.
 * The body offset is kept relative to the widget start, so an edit above
 * the block does not force a DOM rebuild.
 */
export class CodeWidget extends WidgetType {
  readonly bodyOffset: number;

  constructor(
    readonly language: string,
    readonly body: string,
    readonly opensSource: boolean,
    bodyFrom: number,
    from: number,
  ) {
    super();
    this.bodyOffset = bodyFrom - from;
  }

  /** Same code, language and behaviour, wherever the block sits. */
  eq(other: CodeWidget): boolean {
    return (
      this.opensSource === other.opensSource &&
      this.bodyOffset === other.bodyOffset &&
      this.language === other.language &&
      this.body === other.body
    );
  }

  toDOM(view: EditorView): HTMLElement {
    const card = codeCard(this.language, this.body);
    const wrap = document.createElement("div");
    wrap.className = this.opensSource
      ? "md-code-card is-editable"
      : "md-code-card";
    if (card.language.length > 0) {
      const label = document.createElement("span");
      label.className = "md-code-lang";
      label.textContent = card.language;
      wrap.append(label);
    }
    const body = document.createElement("div");
    body.className = "md-code-card-body";
    for (const line of card.lines) {
      const row = document.createElement("div");
      row.className = "md-code-line";
      const number = document.createElement("span");
      number.className = "md-code-n";
      number.textContent = String(line.number);
      const src = document.createElement("span");
      src.className = "md-code-src";
      for (const span of line.spans) {
        if (span.kind === "text") {
          src.append(span.text);
          continue;
        }
        const token = document.createElement("span");
        token.className = `md-syn-${span.kind}`;
        token.textContent = span.text;
        src.append(token);
      }
      row.append(number, src);
      body.append(row);
    }
    wrap.append(body);
    if (this.opensSource) {
      bindOpenSource(wrap, view, (event) =>
        sourcePosFromCodeClick(
          view.posAtDOM(wrap) + this.bodyOffset,
          this.body,
          wrap,
          event.clientX,
          event.clientY,
        ),
      );
    }
    return wrap;
  }

  ignoreEvent(event: Event): boolean {
    return shouldIgnoreGraphicEvent(event, this.opensSource);
  }
}

/**
 * Renders a thematic break. In Edit a click opens the `---` source line.
 */
export class HrWidget extends WidgetType {
  constructor(readonly opensSource = false) {
    super();
  }

  eq(other: HrWidget): boolean {
    return this.opensSource === other.opensSource;
  }

  toDOM(view: EditorView): HTMLElement {
    const wrap = document.createElement("div");
    wrap.className = this.opensSource ? "md-hr-wrap is-editable" : "md-hr-wrap";
    const rule = document.createElement("hr");
    rule.className = "md-hr";
    wrap.append(rule);
    if (this.opensSource) {
      bindOpenSource(wrap, view, () => view.posAtDOM(wrap));
    }
    return wrap;
  }

  ignoreEvent(event: Event): boolean {
    return shouldIgnoreGraphicEvent(event, this.opensSource);
  }
}

/**
 * Renders a blockquote or Obsidian callout without `>` marks; callout links
 * follow on Cmd/Ctrl-click.
 */
export class QuoteWidget extends WidgetType {
  constructor(readonly content: QuoteContent) {
    super();
  }

  eq(other: QuoteWidget): boolean {
    return sameData(this.content, other.content);
  }

  toDOM(): HTMLElement {
    if ("calloutType" in this.content) {
      const { calloutType, title, body } = this.content;
      return calloutDom(calloutType, title, body);
    }
    const quote = document.createElement("blockquote");
    quote.className = "md-quote-graphic";
    for (const line of this.content.lines) {
      const paragraph = document.createElement("p");
      paragraph.textContent = line;
      quote.append(paragraph);
    }
    return quote;
  }

  ignoreEvent(): boolean {
    return false;
  }
}

function calloutDom(
  type: string,
  title: string,
  bodyNodes: CellNode[][],
): HTMLElement {
  const wrap = document.createElement("aside");
  wrap.className = `md-callout md-callout-${type}`;
  wrap.dataset.callout = type;
  const titleEl = document.createElement("div");
  titleEl.className = "md-callout-title";
  titleEl.textContent = title;
  wrap.append(titleEl);
  const body = document.createElement("div");
  body.className = "md-callout-body";
  for (const line of bodyNodes) {
    const paragraph = document.createElement("p");
    appendNodes(paragraph, line);
    body.append(paragraph);
  }
  wrap.append(body);
  bindLinkFollow(wrap);
  return wrap;
}

/**
 * Opens the widget's source at the clicked position on a primary mousedown.
 * A link-follow gesture is left to the link's click handler instead, and the
 * browser must not move the caret for it.
 */
function bindOpenSource(
  wrap: HTMLElement,
  view: EditorView,
  resolvePos: (event: MouseEvent) => number,
): void {
  wrap.addEventListener("mousedown", (event) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    if (followHrefAt(event) !== undefined) {
      return;
    }
    event.stopPropagation();
    const head = resolvePos(event);
    view.dispatch({
      selection: graphicSelection(
        head,
        event.shiftKey,
        view.state.selection.main.anchor,
      ),
    });
    view.focus();
  });
}

/**
 * Own the whole click gesture so CM cannot reposition after we open source.
 */
function shouldIgnoreGraphicEvent(event: Event, opensSource: boolean): boolean {
  if (!opensSource) {
    return false;
  }
  if ((event as MouseEvent).button !== 0 && event.type !== "click") {
    return false;
  }
  return (
    event.type === "mousedown" ||
    event.type === "mouseup" ||
    event.type === "click"
  );
}

function rowEl(cellTag: "th" | "td", cells: TableCell[]): HTMLTableRowElement {
  const row = document.createElement("tr");
  for (const cell of cells) {
    const el = document.createElement(cellTag);
    renderedCells.set(el, cell);
    appendNodes(el, cell.nodes);
    row.append(el);
  }
  return row;
}

function appendNodes(parent: HTMLElement, nodes: CellNode[]): void {
  for (const node of nodes) {
    parent.append(nodeToDom(node));
  }
}

function nodeToDom(node: CellNode): Node {
  if (node.kind === "text") {
    return document.createTextNode(node.text);
  }
  if (node.kind === "link") {
    return linkElement(node.text, node.href);
  }
  if (node.kind === "wiki") {
    const el = document.createElement("span");
    el.className = "md-wiki";
    el.textContent = node.text;
    return el;
  }
  const el = document.createElement(node.kind);
  el.className = `md-${node.kind}`;
  appendNodes(el, node.children);
  return el;
}

/**
 * Structural equality of plain widget data (cell trees, offsets).
 */
function sameData(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}
