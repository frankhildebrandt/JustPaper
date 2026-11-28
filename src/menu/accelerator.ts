/**
 * Returns whether a keyboard event matches a Tauri-style accelerator string.
 */
export function matchesAccelerator(
  event: KeyboardEvent,
  accelerator: string,
): boolean {
  const parts = accelerator.split("+").map((part) => part.trim());
  let cmdOrCtrl = false;
  let expectCtrl = false;
  let expectMeta = false;
  let expectShift = false;
  let expectAlt = false;
  let key = "";

  for (const part of parts) {
    const lower = part.toLowerCase();
    if (lower === "cmdorctrl" || lower === "commandorcontrol") {
      cmdOrCtrl = true;
    } else if (lower === "cmd" || lower === "command" || lower === "super") {
      expectMeta = true;
    } else if (lower === "ctrl" || lower === "control") {
      expectCtrl = true;
    } else if (lower === "shift") {
      expectShift = true;
    } else if (lower === "alt" || lower === "option") {
      expectAlt = true;
    } else {
      key = part;
    }
  }

  if (cmdOrCtrl) {
    if (!(event.ctrlKey || event.metaKey)) {
      return false;
    }
  } else {
    if (event.ctrlKey !== expectCtrl) {
      return false;
    }
    if (event.metaKey !== expectMeta) {
      return false;
    }
  }
  if (event.shiftKey !== expectShift) {
    return false;
  }
  if (event.altKey !== expectAlt) {
    return false;
  }

  const expected = key.toUpperCase();
  if (
    expected.startsWith("F") &&
    expected.length > 1 &&
    !Number.isNaN(Number(expected.slice(1)))
  ) {
    return event.key.toUpperCase() === expected;
  }
  if (event.key.toUpperCase() === expected) {
    return true;
  }
  const arrow = arrowKey(expected);
  if (arrow !== undefined && event.key.toUpperCase() === arrow) {
    return true;
  }
  if (/^\d$/.test(expected)) {
    return event.code === `Digit${expected}` || event.code === `Numpad${expected}`;
  }
  if (/^[A-Z]$/.test(expected)) {
    return event.code === `Key${expected}`;
  }
  return false;
}

function arrowKey(expected: string): string | undefined {
  switch (expected) {
    case "LEFT":
      return "ARROWLEFT";
    case "RIGHT":
      return "ARROWRIGHT";
    case "UP":
      return "ARROWUP";
    case "DOWN":
      return "ARROWDOWN";
    default:
      return undefined;
  }
}
