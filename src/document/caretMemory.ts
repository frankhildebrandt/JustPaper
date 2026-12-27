import { bindDebounce } from "../debounce";
import type { EditorBuffer } from "./editorBuffer";
import { loadRecents, loadStoredSession, saveStoredSession } from "./persistence";
import type { KeyValueStore } from "./ports";
import type { SessionStore } from "./sessionStore";

const CARET_PERSIST_DELAY_MS = 400;

export type CaretMemory = {
  offsetFor: (path: string) => number;
  onCaretMoved: () => void;
  persist: () => void;
};

type CaretMemoryDeps = {
  store: SessionStore;
  storage: KeyValueStore;
  buffer: EditorBuffer;
};

/**
 * Track movements immediately so a fast file switch cannot lose the previous
 * caret. Storage is shared by all windows, so a save only overrides the carets
 * this window has moved.
 */
export function bindCaretMemory({
  store,
  storage,
  buffer,
}: CaretMemoryDeps): CaretMemory {
  const carets = new Map<string, number>();

  const storedCarets = () => loadStoredSession(storage)?.carets ?? {};

  function capture(): boolean {
    const { path } = store.get();
    if (path === null || buffer.isApplying()) return false;
    carets.set(path, buffer.content.getCaretOffset());
    return true;
  }

  function save(): void {
    const { path, recents, projectRoot, typstMain } = store.get();
    const kept = new Set([path, ...recents, ...loadRecents(storage)]);
    const merged = Object.entries({ ...storedCarets(), ...Object.fromEntries(carets) });
    saveStoredSession(storage, {
      root: projectRoot,
      lastFile: path,
      carets: Object.fromEntries(merged.filter(([file]) => kept.has(file))),
      typstMain,
    });
  }

  const debounced = bindDebounce(save, CARET_PERSIST_DELAY_MS);
  return {
    offsetFor: (path) => carets.get(path) ?? storedCarets()[path] ?? 0,
    onCaretMoved() {
      if (capture()) debounced.schedule();
    },
    persist() {
      // On a rename the current caret now belongs to the new path.
      debounced.cancel();
      capture();
      save();
    },
  };
}
