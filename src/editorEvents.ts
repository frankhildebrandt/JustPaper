export function isModifierKey(key: string): boolean {
  return key === "Shift" || key === "Control" || key === "Alt" || key === "Meta";
}

/** One input gesture can produce several caret events before the next paint. */
export function coalesceToFrame(handler: () => void) {
  let pending: number | undefined;
  return {
    schedule() {
      if (pending !== undefined) return;
      pending = requestAnimationFrame(() => {
        pending = undefined;
        handler();
      });
    },
    cancel() {
      if (pending !== undefined) cancelAnimationFrame(pending);
      pending = undefined;
    },
  };
}
