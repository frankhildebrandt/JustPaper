// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { bindTypewriterScroll, textareaTypewriterTarget } from "./typewriter";

afterEach(() => vi.useRealTimers());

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

it("measures once per frame and cancels pending measurements on a surface switch", () => {
  vi.useFakeTimers();
  const textarea = document.createElement("textarea");
  const measure = vi.fn();
  const stop = textareaTypewriterTarget(textarea).onCaretMoved(measure);
  textarea.dispatchEvent(new Event("input"));
  textarea.dispatchEvent(new Event("keyup"));
  vi.advanceTimersToNextFrame();
  expect(measure).toHaveBeenCalledOnce();
  textarea.dispatchEvent(new Event("input"));
  stop();
  vi.advanceTimersToNextFrame();
  expect(measure).toHaveBeenCalledOnce();
});
