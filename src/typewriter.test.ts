// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { bindTypewriterScroll } from "./typewriter";

afterEach(() => vi.unstubAllGlobals());

/** A text of 200px height with lines of 20px and its caret at `caret`. */
function mount(caret: number) {
  const scrollElement = document.createElement("div");
  const contentElement = document.createElement("div");
  scrollElement.append(contentElement);
  document.body.append(scrollElement);
  scrollElement.style.lineHeight = "20px";
  Object.defineProperty(scrollElement, "clientHeight", { value: 200 });
  const observed = new Set<Element>();
  let resized!: () => void;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(listener: () => void) {
        resized = listener;
      }
      observe = (element: Element) => observed.add(element);
      disconnect = () => observed.clear();
    },
  );
  let moved!: () => void;
  let measured!: () => void;
  const disconnect = bindTypewriterScroll({
    scrollElement,
    contentElement,
    isFocused: () => true,
    measureCaretTopPx: () => caret,
    onCaretMoved: (listener) => {
      moved = listener;
      return () => {};
    },
    onMeasured: (listener) => {
      measured = listener;
      return () => {};
    },
  });
  return {
    scrollElement,
    observed,
    fire: (event: Event) => scrollElement.dispatchEvent(event),
    /** Moves the caret, as writing does. */
    move: (to: number) => {
      caret = to;
      moved();
    },
    /** Wraps the text anew, which moves the caret line as well. */
    wrap: (to: number) => {
      caret = to;
      resized();
    },
    /** Finds the caret line elsewhere than guessed before its part was drawn. */
    measure: (at: number) => {
      caret = at;
      measured();
    },
    disconnect,
  };
}

it("lets the reader scroll until typing resumes", () => {
  const { scrollElement, fire, move, disconnect } = mount(170);
  expect(scrollElement.scrollTop).toBe(80);
  move(190);
  expect(scrollElement.scrollTop).toBe(100);
  fire(new WheelEvent("wheel"));
  scrollElement.scrollTop = 40;
  fire(new KeyboardEvent("keydown", { key: "Shift" }));
  move(190);
  expect(scrollElement.scrollTop).toBe(40);
  fire(new KeyboardEvent("keydown", { key: "ArrowDown" }));
  expect(scrollElement.scrollTop).toBe(100);
  disconnect();
});

it("keeps the caret line in the middle while the text wraps anew, whatever scrolls it", () => {
  const { scrollElement, observed, fire, wrap, disconnect } = mount(170);
  expect(observed).toEqual(new Set([scrollElement, scrollElement.firstElementChild]));
  wrap(900);
  fire(new Event("scroll"));
  scrollElement.scrollTop = 500;
  fire(new Event("scroll"));
  wrap(190);
  expect(scrollElement.scrollTop).toBe(100);
  disconnect();
});

it("goes after the caret line once real heights replace the guessed ones", () => {
  const { scrollElement, fire, wrap, measure, disconnect } = mount(170);
  wrap(900);
  measure(1200);
  expect(scrollElement.scrollTop).toBe(1110);
  measure(1000);
  expect(scrollElement.scrollTop).toBe(910);
  fire(new WheelEvent("wheel"));
  measure(1200);
  expect(scrollElement.scrollTop).toBe(910);
  disconnect();
});

it.each([new WheelEvent("wheel"), new Event("pointerdown"), new Event("click")])(
  "leaves the text where the reader put it when it wraps anew (%o)",
  (gesture) => {
    const { scrollElement, fire, wrap, disconnect } = mount(170);
    fire(gesture);
    wrap(900);
    expect(scrollElement.scrollTop).toBe(80);
    disconnect();
  },
);
