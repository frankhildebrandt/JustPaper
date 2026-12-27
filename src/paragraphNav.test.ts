// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";
import { mountEditor } from "./markdown/editor.testkit";
import { bindParagraphNav, tickTopsPx } from "./paragraphNav";

it("keeps all paragraph targets usable even when the ticks must overlap", () => {
  const tops = tickTopsPx({
    count: 400,
    viewHeightPx: 600,
    tickHeightPx: 2,
    gapPx: 8,
    insetPx: 12,
  });
  expect(tops[0]).toBe(12);
  expect(tops[399]).toBeCloseTo(586);
  expect(tops.every((top, index) => !index || top > tops[index - 1])).toBe(
    true,
  );
});

it("tracks the paragraph under the pointer without moving the caret and jumps to an edited paragraph on click", ({
  onTestFinished,
}) => {
  const { editor } = mountEditor();
  const host = document.createElement("nav");
  Object.defineProperty(host, "clientHeight", { value: 100 });
  editor.setDocument("one\n\ntwo\n\nthree", 1, true);
  const scroll = editor.scrollElement;
  vi.spyOn(editor, "offsetAtClientPoint").mockReturnValue(6);
  const reveal = vi.spyOn(editor, "revealCaret").mockImplementation(() => {});
  const nav = bindParagraphNav(host, editor);
  onTestFinished(nav.disconnect);
  nav.setEnabled(true);
  const active = () =>
    host.querySelector(".is-active")?.getAttribute("aria-label");
  expect(active()).toBe("Absatz 1");
  document.dispatchEvent(new PointerEvent("pointermove", { clientY: 40 }));
  document.dispatchEvent(new WheelEvent("wheel"));
  scroll.dispatchEvent(new Event("scroll"));
  expect(active()).toBe("Absatz 2");
  expect(editor.getCaretOffset()).toBe(0);
  editor.replaceRange(0, 0, "title ");
  expect(active()).toBe("Absatz 1");
  host.querySelectorAll("button")[2].click();
  expect(editor.getCaretOffset()).toBe(editor.getDocument().indexOf("three"));
  expect(reveal).toHaveBeenCalledOnce();
  expect(active()).toBe("Absatz 3");
});
