import type { EditorView } from "@codemirror/view";
import { pointerSelectingField, setPointerSelecting } from "./editorFields";
import { onGestureEnd } from "./pointerGestureEnd";
import { selectionLockHolds } from "./revealTiming";

/** How long after a pointer gesture the selection is re-asserted. */
const SELECTION_LOCK_MS = 180;
/** Delay of the last re-assert, just after the lock window closes. */
const SELECTION_LOCK_FINAL_CHECK_MS = 200;

type Snap = { anchor: number; head: number };

export type PointerSelectionLock = {
  /** Drops the lock, e.g. because a keyboard gesture supersedes it. */
  release(): void;
  /** Removes all listeners. */
  destroy(): void;
};

/**
 * WebKit workaround: mark reveal is deferred while CodeMirror owns a
 * pointer gesture (click, drag, multi-click, auto-scroll). After mouseup
 * the reveal mutates the DOM, and WebKit's stale contenteditable caret
 * could win, so the gesture's selection is re-asserted for a short window.
 * Graphic widgets own their clicks and are left alone.
 */
export function bindPointerSelectionLock(
  view: EditorView,
): PointerSelectionLock {
  let lockSnap: Snap | null = null;
  let lockUntilMs = 0;
  let gesture = 0;
  let cancelPointerEnd: (() => void) | null = null;

  const holds = (): boolean => selectionLockHolds(lockUntilMs, Date.now());

  const snapSelection = (): void => {
    const snap = lockSnap && holds() ? lockSnap : null;
    if (!snap) {
      return;
    }
    const main = view.state.selection.main;
    if (main.anchor !== snap.anchor || main.head !== snap.head) {
      view.dispatch({ selection: snap });
    }
  };

  const onNativeSelectionDrift = (): void => {
    if (lockSnap !== null && holds()) {
      snapSelection();
    }
  };

  const release = (): void => {
    lockSnap = null;
    lockUntilMs = 0;
    document.removeEventListener("selectionchange", onNativeSelectionDrift);
  };

  const arm = (snap: Snap): void => {
    lockSnap = snap;
    lockUntilMs = Date.now() + SELECTION_LOCK_MS;
    document.addEventListener("selectionchange", onNativeSelectionDrift);
  };

  const finishGesture = (current: number): void => {
    if (current !== gesture || !view.state.field(pointerSelectingField)) {
      return;
    }
    const main = view.state.selection.main;
    const snap = { anchor: main.anchor, head: main.head };
    arm(snap);
    view.dispatch({ effects: setPointerSelecting.of(false), selection: snap });
    snapSelection();
    window.setTimeout(() => {
      snapSelection();
      if (!holds()) {
        release();
      }
    }, SELECTION_LOCK_FINAL_CHECK_MS);
  };

  const onPointerSelectStart = (event: MouseEvent): void => {
    if (event.button !== 0 || startsOnGraphicWidget(event)) {
      return;
    }
    gesture += 1;
    const current = gesture;
    release();
    view.dispatch({ effects: setPointerSelecting.of(true) });
    cancelPointerEnd?.();
    cancelPointerEnd = onGestureEnd(window, () => {
      cancelPointerEnd = null;
      afterTwoFrames(() => finishGesture(current));
    });
  };

  view.contentDOM.addEventListener("mousedown", onPointerSelectStart, true);
  return {
    release,
    destroy(): void {
      view.contentDOM.removeEventListener("mousedown", onPointerSelectStart, true);
      release();
      cancelPointerEnd?.();
    },
  };
}

/** Whether the gesture starts on a graphic widget that maps its own clicks. */
function startsOnGraphicWidget(event: MouseEvent): boolean {
  const target = event.target;
  const element =
    target instanceof Element
      ? target
      : target instanceof Node
        ? target.parentElement
        : null;
  return element?.closest(".md-table-wrap, .md-code-card, .md-hr-wrap") != null;
}

/** Runs `run` after the next two animation frames, once reveal has painted. */
function afterTwoFrames(run: () => void): void {
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(run);
  });
}
