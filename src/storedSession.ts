export type StoredSession = {
  root: string | null;
  lastFile: string | null;
  carets: Record<string, number>;
  typstMain: string | null;
};

/**
 * Reads a persisted session snapshot, ignoring corrupt storage.
 */
export function parseStoredSession(raw: string | null): StoredSession | null {
  if (raw === null) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== "object") {
      return null;
    }
    const record = parsed as Record<string, unknown>;
    const root = asString(record.root);
    const lastFile = asString(record.lastFile);
    if (root === null && lastFile === null && record.root !== null) {
      return null;
    }
    if (typeof record.lastFile === "number") {
      return null;
    }
    const carets = parseCarets(record.carets);
    const legacy = record.caretOffset;
    if (typeof legacy === "number" && lastFile !== null && carets[lastFile] === undefined) {
      carets[lastFile] = legacy;
    }
    return { root, lastFile, carets, typstMain: asString(record.typstMain) };
  } catch {
    return null;
  }
}

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function parseCarets(value: unknown): Record<string, number> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  const next: Record<string, number> = {};
  for (const [path, offset] of Object.entries(value)) {
    if (typeof offset === "number" && Number.isFinite(offset)) {
      next[path] = offset;
    }
  }
  return next;
}
