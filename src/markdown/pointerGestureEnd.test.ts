import { describe, expect, it, vi } from "vitest";
import { onGestureEnd } from "./pointerGestureEnd";

describe("onGestureEnd", () => {
  it.each(["dragend", "drop", "pointercancel"])(
    "fires once on %s and then detaches every listener",
    (type) => {
      const target = new EventTarget();
      const end = vi.fn();
      onGestureEnd(target, end);

      target.dispatchEvent(new Event(type));
      target.dispatchEvent(new Event("mouseup"));

      expect(end).toHaveBeenCalledTimes(1);
    },
  );

  it("detaches without firing when cancelled", () => {
    const target = new EventTarget();
    const end = vi.fn();
    const cancel = onGestureEnd(target, end);

    cancel();
    target.dispatchEvent(new Event("mouseup"));

    expect(end).not.toHaveBeenCalled();
  });
});
