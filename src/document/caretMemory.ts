import { bindDebounce } from "../debounce";
import {
  caretFor,
  pruneCarets,
  rememberCaret,
  renameCaret,
} from "../storedSession";
import type { EditorBuffer } from "./editorBuffer";
import { saveStoredSession } from "./persistence";
import type { KeyValueStore } from "./ports";
import type { SessionStore } from "./sessionStore";

const CARET_PERSIST_DELAY_MS = 400;

export type CaretMemory = {
  capture: () => void;
  offsetFor: (path: string) => number;
  rename: (from: string, to: string) => void;
  persist: () => void;
  schedulePersist: () => void;
  flush: () => Promise<void>;
  cancel: () => void;
};

type CaretMemoryDeps = {
  store: SessionStore;
  storage: KeyValueStore;
  buffer: EditorBuffer;
  initial: Record<string, number>;
};

/**
 * Remembers the caret per file and persists it with the project snapshot.
 */
export function bindCaretMemory(deps: CaretMemoryDeps): CaretMemory {
  const { store, storage, buffer } = deps;
  let carets = deps.initial;

  const capture = (): void => {
    const path = store.get().path;
    if (buffer.isApplying() || path === null) {
      return;
    }
    carets = rememberCaret(carets, path, buffer.content.getCaretOffset());
  };

  const persist = (): void => {
    capture();
    const session = store.get();
    const keep = session.path === null ? session.recents : [...session.recents, session.path];
    carets = pruneCarets(carets, keep);
    saveStoredSession(storage, {
      root: session.projectRoot,
      lastFile: session.path,
      carets,
      typstMain: session.typstMain,
    });
  };

  const debounced = bindDebounce(persist, CARET_PERSIST_DELAY_MS);

  return {
    capture,
    offsetFor: (path) => caretFor(carets, path),
    rename: (from, to) => {
      carets = renameCaret(carets, from, to);
    },
    persist,
    schedulePersist: debounced.schedule,
    flush: debounced.flush,
    cancel: debounced.cancel,
  };
}
