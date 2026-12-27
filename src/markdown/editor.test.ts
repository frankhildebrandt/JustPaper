// @vitest-environment happy-dom
import { undo } from "@codemirror/commands";
import { runScopeHandlers } from "@codemirror/view";
import { afterEach, expect, it, vi } from "vitest";
import { mountEditor } from "./editor.testkit";
import { DEFAULT_MARKDOWN_FEATURES } from "./features";
import { graphicWidgetFromDomPos } from "./graphicWidgetDom";
import { ImageWidget } from "./inlineWidgets";
import { domPosFromGlyphPoint } from "./visualPos";

afterEach(() => {
  vi.restoreAllMocks();
});

it("isolates undo history when a file is opened on the plain-text surface", () => {
  const { editor, view } = mountEditor();
  editor.setDocument("file A", 1, true);
  editor.replaceRange(6, 6, " edited");
  editor.setParserMode("plain");
  const changed = vi.fn();
  editor.onChange(changed);
  editor.setDocument("file B\nnext", 2, true);
  editor.setParserMode("markdownEdit");
  expect(changed).not.toHaveBeenCalled();
  expect(undo(view)).toBe(false);
  expect(editor.getDocument()).toBe("file B\nnext");
  expect(editor.getCaretOffset()).toBe(7);
  editor.replaceRange(7, 7, "more ");
  expect(undo(view)).toBe(true);
  expect(editor.getDocument()).toBe("file B\nnext");
});

it("keeps undo on a refresh but drops it for a new file with identical text", () => {
  const { editor, view } = mountEditor();
  editor.setDocument("same", 1, true);
  const changed = vi.fn();
  editor.onChange(changed);
  editor.replaceRange(4, 4, "!");
  editor.setDocument("same!");
  expect(editor.getCaretOffset()).toBe(5);
  expect(changed).toHaveBeenCalledTimes(1);
  expect(undo(view)).toBe(true);
  expect(editor.getDocument()).toBe("same");
  editor.replaceRange(4, 4, "!");
  editor.setParserMode("plain");
  editor.setDocument("same!", 1, true);
  editor.setParserMode("markdownEdit");
  expect(undo(view)).toBe(false);
  expect(editor.getDocument()).toBe("same!");
});

it.each([
  ["markdownEdit", "#"],
  ["typstEdit", "="],
] as const)(
  "edits all six heading levels immediately after a closed code fence in %s",
  (mode, mark) => {
    const { editor, view } = mountEditor();
    const press = (key: string) =>
      runScopeHandlers(view, new KeyboardEvent("keydown", { key }), "editor");
    editor.setParserMode(mode);
    const fence = "```\ncode\n```\n";
    editor.setDocument(fence + "Title", 4, true);
    for (let level = 1; level <= 6; level++) {
      expect(press(mark)).toBe(true);
      expect(editor.getDocument()).toBe(fence + mark.repeat(level) + " Title");
      expect(editor.getCaretOffset()).toBe(fence.length + level + 1);
    }
    expect(press(mark)).toBe(false);
    for (let level = 6; level > 0; level--) expect(press("Backspace")).toBe(true);
    expect(editor.getDocument()).toBe(fence + "Title");
    expect(editor.getCaretOffset()).toBe(fence.length);
  },
);

it("recomputes section focus when the language or heading support changes", () => {
  const { editor, parent } = mountEditor();
  editor.setDocument("# A\n\n= Intro\n\nparagraph\n\n# B\n\nother\n\n= End", 5, true);
  editor.applyHighlightMode("headline");
  const dimmed = () =>
    Array.from(parent.querySelectorAll(".highlight-dim"), (node) => node.textContent).join("");
  expect(dimmed()).toContain("other");
  editor.setParserMode("typstEdit");
  expect(dimmed()).not.toContain("other");
  expect(dimmed()).toContain("End");
  editor.setParserMode("markdownEdit");
  expect(dimmed()).toContain("other");
  editor.setMarkdownFeatures({ ...DEFAULT_MARKDOWN_FEATURES, heading: false });
  expect(dimmed()).toBe("");
});

it("switches editable quote lines to a formatted callout without duplicating its title", () => {
  const { editor, parent } = mountEditor();
  editor.setDocument("> [!HINT]- Title\n> **note**\n> end", 1, true);
  expect(parent.querySelectorAll(".md-blockquote")).toHaveLength(3);
  editor.setParserMode("markdownView");
  const callout = parent.querySelector("aside.md-callout-tip")!;
  expect(callout.querySelector(".md-callout-title")?.textContent).toBe("Title");
  expect(callout.querySelector("strong")?.textContent).toBe("note");
  expect(Array.from(callout.querySelectorAll("p"), (p) => p.textContent)).toEqual([
    "note",
    "end",
  ]);
});

it("toggles the right nested task only in edit mode and supports undo", () => {
  const { editor, view, parent } = mountEditor();
  const original = "- [ ] first\n  - [ ] second";
  editor.setDocument(original, 1, true);
  const task = () => parent.querySelectorAll('[role="checkbox"]')[1];
  task().dispatchEvent(new MouseEvent("mousedown", { button: 2 }));
  expect(editor.getDocument()).toBe(original);
  task().dispatchEvent(new MouseEvent("mousedown", { button: 0, bubbles: true }));
  expect(editor.getDocument()).toBe("- [ ] first\n  - [x] second");
  expect(task().getAttribute("aria-checked")).toBe("true");
  expect(undo(view)).toBe(true);
  editor.setParserMode("markdownView");
  expect(task().getAttribute("aria-readonly")).toBe("true");
  task().dispatchEvent(new MouseEvent("mousedown", { button: 0 }));
  expect(editor.getDocument()).toBe(original);
});

it("follows a wiki link inside a task before considering the task shortcut", () => {
  const { editor, view } = mountEditor();
  const follow = vi.fn();
  editor.setWikiFollow(follow);
  const text = "- [ ] Read [[Notes]]";
  editor.setDocument(text, 1, true);
  const shortcut = () => {
    const modifier = /Mac/.test(navigator.platform) ? { metaKey: true } : { ctrlKey: true };
    const event = new KeyboardEvent("keydown", { key: "Enter", ...modifier });
    return runScopeHandlers(view, event, "editor");
  };
  editor.setCaretOffset(text.indexOf("Notes"));
  expect(shortcut()).toBe(true);
  expect(follow).toHaveBeenCalledWith("Notes");
  expect(editor.getDocument()).toBe(text);
  editor.setCaretOffset(text.indexOf("Read"));
  expect(shortcut()).toBe(true);
  expect(editor.getDocument()).toBe("- [x] Read [[Notes]]");
  expect(follow).toHaveBeenCalledTimes(1);
});

it("finds the right widget after an edit and follows a table link only on a modified click", () => {
  const { editor, view, parent } = mountEditor();
  const open = vi.spyOn(window, "open").mockReturnValue(null);
  const doc = "intro\n\n---\n\n|Header|\n|-|\n|[docs](https://example.org)|";
  editor.setDocument(doc, 1, true);
  const table = parent.querySelector(".md-table-wrap")!;
  editor.replaceRange(0, 0, "title ");
  const { node, offset } = view.domAtPos(editor.getDocument().indexOf("|Header|"));
  expect(graphicWidgetFromDomPos(node, offset)).toBe(table);
  const link = table.querySelector(".md-link")!;
  link.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  expect(open).not.toHaveBeenCalled();
  link.dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
  expect(open).toHaveBeenCalledWith("https://example.org", "_blank", "noopener,noreferrer");
});

it("preserves the widget root and exposes alt text when an image fails", () => {
  const frame = new ImageWidget("missing.png", "Diagramm").toDOM();
  const host = document.createElement("div");
  host.append(frame);
  frame.querySelector("img")!.dispatchEvent(new Event("error"));
  expect(host.firstChild).toBe(frame);
  expect(frame.querySelector("img")).toBeNull();
  expect(frame.textContent).toBe("Diagramm");
});

it("never puts the caret between the UTF-16 halves of an emoji when clicking formatted text", () => {
  const line = document.createElement("span");
  line.textContent = "😀x";
  vi.spyOn(Range.prototype, "getBoundingClientRect").mockImplementation(function (
    this: Range,
  ) {
    return new DOMRect(this.startOffset * 10, 0, (this.endOffset - this.startOffset) * 10, 20);
  });
  expect(domPosFromGlyphPoint(line, 8, 10)?.offset).toBe(0);
  expect(domPosFromGlyphPoint(line, 16, 10)?.offset).toBe(2);
  expect(domPosFromGlyphPoint(line, 30, 10)?.offset).toBe(3);
});
