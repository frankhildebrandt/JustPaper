/**
 * Converts Windows separators to `/` so paths compare the same on every platform.
 */
export function normalizeFsPath(path: string): string {
  return path.replace(/\\/g, "/");
}

function trimTrailingSlashes(path: string): string {
  return path.replace(/\/+$/, "");
}

/**
 * Windows drive and network paths compare case-insensitively; POSIX paths stay exact.
 */
function comparable(path: string, root: string): string {
  return /^(?:[a-z]:(?:\/|$)|\/\/)/i.test(root) ? path.toLowerCase() : path;
}

/**
 * Returns whether `a` and `b` are spellings of the same path.
 */
export function isSamePath(a: string, b: string): boolean {
  const [first, second] = [normalizeFsPath(a), normalizeFsPath(b)];
  return comparable(first, first) === comparable(second, second);
}

/**
 * Returns whether `path` is `root` itself or lies inside it.
 */
export function isUnderRoot(path: string, root: string): boolean {
  const normalizedRoot = trimTrailingSlashes(normalizeFsPath(root));
  const candidate = comparable(normalizeFsPath(path), normalizedRoot);
  const boundary = comparable(normalizedRoot, normalizedRoot);
  return candidate === boundary || candidate.startsWith(`${boundary}/`);
}

/**
 * Returns `path` relative to `root` with `/` separators, or undefined outside it.
 */
export function relativeFromRoot(root: string, path: string): string | undefined {
  const normalizedRoot = trimTrailingSlashes(normalizeFsPath(root));
  const normalizedPath = normalizeFsPath(path);
  const prefix = `${normalizedRoot}/`;
  if (!comparable(normalizedPath, normalizedRoot).startsWith(comparable(prefix, normalizedRoot))) {
    return undefined;
  }
  return normalizedPath.slice(prefix.length);
}

/**
 * Joins a project root and a project-relative path with `/`.
 */
export function joinRoot(root: string, relative: string): string {
  return `${trimTrailingSlashes(normalizeFsPath(root))}/${normalizeFsPath(relative).replace(/^\/+/, "")}`;
}

/**
 * Returns the parent folder of `path`, or undefined for top-level paths.
 */
export function parentDir(path: string): string | undefined {
  const trimmed = trimTrailingSlashes(normalizeFsPath(path));
  const slash = trimmed.lastIndexOf("/");
  if (slash <= 0) {
    return undefined;
  }
  return trimmed.slice(0, slash);
}

/** Resolve dot segments without allowing an absolute path or a climb above the root. */
export function normalizeProjectRelative(path: string): string | undefined {
  const normalized = normalizeFsPath(path);
  if (normalized.startsWith("/") || /^[a-z]:/i.test(normalized)) {
    return undefined;
  }
  const parts: string[] = [];
  for (const part of normalized.split("/")) {
    if (part === "" || part === ".") {
      continue;
    }
    if (part === "..") {
      if (parts.length === 0) {
        return undefined;
      }
      parts.pop();
      continue;
    }
    parts.push(part);
  }
  return parts.length === 0 ? undefined : parts.join("/");
}

export function isSafeProjectRelative(path: string): boolean {
  return normalizeProjectRelative(path) !== undefined;
}

/**
 * Returns the last segment of a `/` or `\` separated path.
 */
export function baseName(path: string): string {
  const normalized = trimTrailingSlashes(normalizeFsPath(path));
  return normalized.slice(normalized.lastIndexOf("/") + 1) || path;
}

/**
 * Returns the parent folder of `path`: "/" for top-level absolute paths and
 * "" for bare names without a folder.
 */
export function dirName(path: string): string {
  const trimmed = trimTrailingSlashes(normalizeFsPath(path));
  const slash = trimmed.lastIndexOf("/");
  if (slash <= 0) {
    return slash === 0 ? "/" : "";
  }
  return trimmed.slice(0, slash);
}

/**
 * Returns the lowercase extension of the last path segment, or "" without one.
 */
export function extensionOf(path: string): string {
  const name = baseName(path);
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? "" : name.slice(dot + 1).toLowerCase();
}
