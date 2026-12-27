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

export function onTextareaCaret(
  textarea: HTMLTextAreaElement,
  listener: () => void,
): () => void {
  const selectionChanged = () => {
    if (document.activeElement === textarea) listener();
  };
  const events = ["input", "click", "keyup"];
  for (const event of events) textarea.addEventListener(event, listener);
  document.addEventListener("selectionchange", selectionChanged);
  return () => {
    for (const event of events) textarea.removeEventListener(event, listener);
    document.removeEventListener("selectionchange", selectionChanged);
  };
}
