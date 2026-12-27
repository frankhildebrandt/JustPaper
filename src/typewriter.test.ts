// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { bindTypewriterScroll } from "./typewriter";

it("lets the reader scroll until typing resumes and ignores programmatic scrolling", () => {
  const scrollElement = document.createElement("div");
  document.body.append(scrollElement);
  scrollElement.style.lineHeight = "20px";
  Object.defineProperty(scrollElement, "clientHeight", { value: 200 });
  let caret = 170;
  let moved!: () => void;
  const disconnect = bindTypewriterScroll({
    scrollElement,
    isFocused: () => true,
    measureCaretTopPx: () => caret,
    onCaretMoved: (listener) => {
      moved = listener;
      return () => {};
    },
  });
  const key = (key: string) =>
    scrollElement.dispatchEvent(new KeyboardEvent("keydown", { key }));
  expect(scrollElement.scrollTop).toBe(80);
  scrollElement.dispatchEvent(new Event("scroll"));
  caret += 20;
  moved();
  expect(scrollElement.scrollTop).toBe(100);
  scrollElement.dispatchEvent(new WheelEvent("wheel"));
  scrollElement.scrollTop = 40;
  key("Shift");
  moved();
  expect(scrollElement.scrollTop).toBe(40);
  key("ArrowDown");
  expect(scrollElement.scrollTop).toBe(100);
  disconnect();
  scrollElement.remove();
});
