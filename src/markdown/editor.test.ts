// @vitest-environment happy-dom
import { undo } from "@codemirror/commands";
import { runScopeHandlers } from "@codemirror/view";
import { afterEach, expect, it, vi } from "vitest";
import { mountEditor, placeUnderPointer } from "./editor.testkit";
import { graphicWidgetFromDomPos } from "./graphicWidgetDom";
import { ImageWidget } from "./inlineWidgets";
import { domPosFromGlyphPoint } from "./visualPos";

afterEach(() => {
  vi.restoreAllMocks();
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
  editor.setDocument("same!", 1, true);
  expect(undo(view)).toBe(false);
  expect(editor.getDocument()).toBe("same!");
});

it.each([
  ["note.md", "#"],
  ["note.typ", "="],
] as const)(
  "edits all six heading levels immediately after a closed code fence in %s",
  (path, mark) => {
    const { editor, view } = mountEditor();
    const press = (key: string) =>
      runScopeHandlers(view, new KeyboardEvent("keydown", { key }), "editor");
    editor.setPath(path);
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

it("recomputes section focus when the language changes", () => {
  const { editor, parent } = mountEditor();
  editor.setDocument("# A\n\n= Intro\n\nparagraph\n\n# B\n\nother\n\n= End", 5, true);
  editor.setHighlightMode("headline");
  const dimmed = () =>
    Array.from(parent.querySelectorAll(".highlight-dim"), (node) => node.textContent).join("");
  expect(dimmed()).toContain("other");
  editor.setPath("note.typ");
  expect(dimmed()).not.toContain("other");
  expect(dimmed()).toContain("End");
  editor.setPath("note.md");
  expect(dimmed()).toContain("other");
});

it("switches editable quote lines to a formatted callout without duplicating its title", () => {
  const { editor, parent } = mountEditor();
  editor.setDocument("> [!HINT]- Title\n> **note**\n> end", 1, true);
  expect(parent.querySelectorAll(".md-blockquote")).toHaveLength(3);
  editor.setReading(true);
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
  editor.setReading(true);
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
  const press = new MouseEvent("mousedown", { bubbles: true, cancelable: true, ctrlKey: true });
  link.dispatchEvent(press);
  expect(press.defaultPrevented).toBe(true);
  expect(editor.getCaretOffset()).toBe(6);
  link.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  expect(open).not.toHaveBeenCalled();
  link.dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
  expect(open).toHaveBeenCalledWith("https://example.org", "_blank", "noopener,noreferrer");
});

it("follows the link under the pointer on a modified click", () => {
  const { editor, view, parent } = mountEditor();
  const follow = vi.fn();
  editor.setWikiFollow(follow);
  editor.setDocument("Text [[Notes]]", 1, true);
  placeUnderPointer(view, "Text [[No".length);
  const line = parent.querySelector(".cm-line")!;
  line.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  expect(follow).not.toHaveBeenCalled();
  line.dispatchEvent(new MouseEvent("click", { bubbles: true, metaKey: true }));
  expect(follow).toHaveBeenCalledExactlyOnceWith("Notes");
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

it("shows Lua files highlighted with line numbers and without Markdown styling", () => {
  const { editor, view, parent } = mountEditor();
  editor.setDocument("# title\nlocal gap = 8 -- px", 2, true);
  expect(parent.querySelector(".md-h1")).not.toBeNull();
  editor.setPath("/home/.config/hyprmac/config.lua");
  expect(editor.kind()).toBe("code");
  expect(parent.querySelector(".md-h1")).toBeNull();
  expect(parent.querySelector(".cm-lineNumbers")).not.toBeNull();
  expect(parent.querySelector(".md-syn-keyword")?.textContent).toBe("local");
  expect(parent.querySelector(".md-syn-comment")?.textContent).toBe("-- px");
  editor.setCaretOffset(0);
  const press = (key: string) =>
    runScopeHandlers(view, new KeyboardEvent("keydown", { key }), "editor");
  press("Tab");
  expect(editor.getDocument().startsWith("  # title")).toBe(true);
  editor.setPath("note.md");
  expect(parent.querySelector(".cm-lineNumbers")).toBeNull();
});

it("shows the raw source on request and keeps links working", () => {
  const { editor, view, parent } = mountEditor();
  const follow = vi.fn();
  editor.setWikiFollow(follow);
  editor.setDocument("text\n\n# Title [[Notes]]", 1, true);
  editor.setFormatted(false);
  expect(parent.querySelector(".md-h1, .md-wiki")).toBeNull();
  editor.setCaretOffset(editor.getDocument().indexOf("Notes"));
  const modifier = /Mac/.test(navigator.platform) ? { metaKey: true } : { ctrlKey: true };
  runScopeHandlers(view, new KeyboardEvent("keydown", { key: "Enter", ...modifier }), "editor");
  expect(follow).toHaveBeenCalledWith("Notes");
});

it("opens find and replace with German labels", () => {
  const { editor, parent } = mountEditor();
  editor.setDocument("one two one", 1, true);
  editor.openSearch();
  expect(parent.querySelector('[placeholder="Suchen"]')).not.toBeNull();
  expect(parent.querySelector('[name="replace"]')).not.toBeNull();
});

it("leaves heading marks typed on an empty line as typed", () => {
  const { editor, view } = mountEditor();
  editor.setDocument("text\n\n", 3, true);
  const press = (key: string) =>
    runScopeHandlers(view, new KeyboardEvent("keydown", { key }), "editor");
  expect(press("#")).toBe(false);
  editor.replaceRange(6, 6, "#");
  expect(press("#")).toBe(false);
  expect(editor.getDocument()).toBe("text\n\n#");
});

it("marks filler words and counts syllables in prose, but not in code or headings", () => {
  const { editor, parent } = mountEditor();
  editor.setDocument("# Eigentlich\n\nDas ist eigentlich gut.\n\n```\neigentlich\n```", 1, true);
  const fillers = () => Array.from(parent.querySelectorAll(".style-filler"), (node) => node.textContent);
  const syllables = () =>
    Array.from(parent.querySelectorAll<HTMLElement>(".syllable-line"), (node) => node.dataset.syllables);
  expect(fillers()).toEqual([]);
  editor.setWritingAid("fillerWords", true);
  editor.setWritingAid("syllables", true);
  expect(fillers()).toEqual(["Eigentlich", "eigentlich"]);
  expect(syllables()).toEqual(["6"]);
  editor.setPath("main.lua");
  expect(fillers()).toEqual([]);
  expect(syllables()).toEqual([]);
});

it.each([
  ["rede.md", "Das ist ein [Text](https://beispiel.de/eigentlich) `eigentlich` und eigentlich"],
  ["titel.md", "Das ist ein [Text](https://beispiel.de \"eigentlich\") und eigentlich"],
  ["rede.typ", "Das ist ein #link(\"https://beispiel.de/eigentlich\")[Text] `eigentlich` und eigentlich"],
])("reads neither addresses nor code for writing aids in %s", (path, document) => {
  const { editor, view, parent } = mountEditor();
  editor.setPath(path);
  editor.setDocument(`${document}\n\nEnde`, 3, true);
  editor.setWritingAid("fillerWords", true);
  editor.setWritingAid("syllables", true);
  const fillers = parent.querySelectorAll(".style-filler");
  expect(Array.from(fillers, (node) => node.textContent)).toEqual(["eigentlich"]);
  expect(view.posAtDOM(fillers[0])).toBe(document.lastIndexOf("eigentlich"));
  expect(parent.querySelector<HTMLElement>(".syllable-line")?.dataset.syllables).toBe("8");
});

it("asks the system to check spelling in prose only", () => {
  const { editor, view } = mountEditor();
  const checked = () => view.contentDOM.getAttribute("spellcheck");
  expect(checked()).toBe("false");
  editor.setSpelling(true);
  expect(checked()).toBe("true");
  editor.setPath("main.lua");
  expect(checked()).toBe("false");
  editor.setPath("rede.md");
  expect(checked()).toBe("true");
});
