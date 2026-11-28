import type { DocumentSession } from "../documentSession";

export type SessionListener = (
  previous: DocumentSession,
  current: DocumentSession,
) => void;

export type SessionStore = {
  get: () => DocumentSession;
  set: (next: DocumentSession) => void;
  subscribe: (listener: SessionListener) => () => void;
};

/**
 * Holds the current document session and tells subscribers about every change.
 */
export function createSessionStore(initial: DocumentSession): SessionStore {
  let current = initial;
  const listeners = new Set<SessionListener>();
  return {
    get: () => current,
    set: (next) => {
      const previous = current;
      current = next;
      for (const listener of listeners) {
        listener(previous, current);
      }
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
