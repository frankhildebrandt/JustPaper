// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";
import { mountEditor } from "./markdown/editor.testkit";
import { bindParagraphNav, visibleTicks } from "./paragraphNav";

it("shows only as many ticks as fit with their gap, spread from the first to the last paragraph", () => {
  const ticks = visibleTicks(1680, 600);
  expect(ticks).toHaveLength(58);
  expect([ticks[0].index, ticks[57].index]).toEqual([0, 1679]);
  expect(ticks.every(({ topPx }, tick) => !tick || topPx - ticks[tick - 1].topPx === 10)).toBe(true);
  expect(ticks[0].topPx).toBeGreaterThanOrEqual(12);
  expect(ticks[57].topPx + 2).toBeLessThanOrEqual(588);
  expect(visibleTicks(3, 600).map(({ index }) => index)).toEqual([0, 1, 2]);
  expect(visibleTicks(1680, 0)).toHaveLength(1);
});

it("marks the tick next to the caret in a long text", ({ onTestFinished }) => {
  const { editor } = mountEditor();
  const host = document.createElement("nav");
  Object.defineProperty(host, "clientHeight", { value: 100 });
  editor.setDocument(Array.from({ length: 71 }, (_, index) => `p${index}`).join("\n\n"), 1, true);
  const nav = bindParagraphNav(host, editor);
  onTestFinished(nav.disconnect);
  nav.setEnabled(true);
  const active = () => [...host.querySelectorAll(".is-active")].map((tick) => tick.getAttribute("aria-label"));
  expect(host.childElementCount).toBe(8);
  editor.setCaretOffset(editor.getDocument().indexOf("p25"));
  expect(active()).toEqual(["Absatz 21"]);
  editor.setCaretOffset(editor.getDocument().length);
  expect(active()).toEqual(["Absatz 71"]);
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
