import { bindDebounce } from "../debounce";
import type { EditorBuffer } from "./editorBuffer";
import { saveStoredSession } from "./persistence";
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
  initial: Record<string, number>;
};

/** Track movements immediately so a fast file switch cannot lose the previous caret. */
export function bindCaretMemory({
  store,
  storage,
  buffer,
  initial,
}: CaretMemoryDeps): CaretMemory {
  const carets = new Map(Object.entries(initial));

  function capture(): boolean {
    const { path } = store.get();
    if (path === null || buffer.isApplying()) return false;
    carets.set(path, buffer.content.getCaretOffset());
    return true;
  }

  function save(): void {
    const { path, recents, projectRoot, typstMain } = store.get();
    for (const file of carets.keys()) {
      if (file !== path && !recents.includes(file)) carets.delete(file);
    }
    saveStoredSession(storage, {
      root: projectRoot,
      lastFile: path,
      carets: Object.fromEntries(carets),
      typstMain,
    });
  }

  const debounced = bindDebounce(save, CARET_PERSIST_DELAY_MS);
  return {
    offsetFor: (path) => carets.get(path) ?? 0,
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
