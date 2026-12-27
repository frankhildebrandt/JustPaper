import { expect, it } from "vitest";
import {
  caretRevealsGraphic,
  caretSkippedGraphic,
  enterGraphicAcross,
  enterGraphicAlong,
  graphicSelection,
  widgetEnd,
} from "./graphicNav";
import { parseMarkdown } from "./parse";

it("crosses blank lines on entry and exit without hijacking interior or wrapped lines", () => {
  const source = "intro\n \n|h|\n|-|\n|b|\n\nend";
  const table = parseMarkdown(source).find((block) => block.kind === "table")!;
  const end = source.indexOf("end");
  const move = (from: number, direction: 1 | -1) =>
    enterGraphicAlong(source, [table], from, direction);
  expect(move(5, 1)).toBe(table.from);
  expect(move(2, 1)).toBeUndefined();
  expect(move(end, -1)).toBe(table.to);
  expect(move(end + 1, -1)).toBeUndefined();
  expect(move(table.from + 1, -1)).toBe(table.from - 1);
  expect(move(table.to - 1, 1)).toBe(end);
  expect(move(source.indexOf("-"), -1)).toBeUndefined();
  expect(move(source.indexOf("-"), 1)).toBeUndefined();
});

it("enters only the nearest graphic even if CodeMirror skips several at once", () => {
  const source = "top\n\n---\n\n~~~ts\nx\n~~~\nend";
  const spans = parseMarkdown(source).filter(
    (block) => block.kind === "hr" || block.kind === "codeblock",
  );
  const first = source.indexOf("---");
  const end = source.indexOf("end");
  expect(caretSkippedGraphic(source, spans, 0, end)).toBe(first);
  expect(caretSkippedGraphic(source, spans, end, 0)).toBe(end - 1);
  expect(enterGraphicAcross(source, spans, first - 1, 1)).toBe(first);
  expect(enterGraphicAcross(source, spans, end, -1)).toBe(end - 1);
  expect(enterGraphicAcross(source, spans, first, 1)).toBeUndefined();
  expect(graphicSelection(first, true, end)).toEqual({ anchor: end, head: first });
});

it("consumes the closing fence newline exactly once and reveals source at EOF", () => {
  const fence = "~~~\ncode\n~~~";
  const source = fence + "\n\ntext";
  const [block] = parseMarkdown(source);
  expect(widgetEnd(source, block)).toBe(fence.length + 1);
  expect(caretRevealsGraphic(source, block, fence.length)).toBe(true);
  expect(caretRevealsGraphic(source, block, fence.length + 1)).toBe(false);
  expect(caretRevealsGraphic(fence, parseMarkdown(fence)[0], fence.length)).toBe(true);
});
