import type { ProjectNote, SearchHit } from "../document/types";
import { incomingReferences } from "../searchLines";
import { parseTypst, type InlineSpan } from "./parse";
import { dirName, normalizeFsPath, normalizeProjectRelative } from "../projectPath";

type TypstInclude = {
  path: string;
  from: number;
};

type OutgoingTypstInclude = {
  target: string;
  path: string | undefined;
};

const MAX_TYPST_PROJECT_FILES = 1_000;
const MAX_TYPST_PROJECT_CHARS = 25_000_000;

type TypstProjectLimits = {
  maxFiles?: number;
  maxChars?: number;
};

/**
 * Returns every `#include` path in Typst markup, in source order.
 */
export function typstIncludesIn(source: string): TypstInclude[] {
  if (!source.includes("#include")) return [];
  const includes: TypstInclude[] = [];
  const walk = (items: readonly InlineSpan[]): void => {
    for (const span of items) {
      if (span.kind === "hash" && span.includePath !== undefined) {
        includes.push({ path: span.includePath, from: span.from });
      }
      if ("children" in span) walk(span.children);
    }
  };
  for (const block of parseTypst(source)) {
    if (block.kind !== "codeblock") walk(block.children);
  }
  return includes;
}

/**
 * Resolves an include path relative to the including file, or undefined if it
 * leaves the project root. A leading "/" starts at the project root, as in Typst.
 */
export function resolveTypstInclude(
  fromRelative: string,
  includePath: string,
): string | undefined {
  const trimmed = normalizeFsPath(includePath).trim();
  if (!trimmed || /^[a-z]:/i.test(trimmed)) return undefined;
  if (trimmed.startsWith("/")) return normalizeProjectRelative(trimmed.replace(/^\/+/, ""));
  const fromDir = dirName(fromRelative);
  return normalizeProjectRelative(fromDir ? `${fromDir}/${trimmed}` : trimmed);
}

/**
 * Walks `#include` edges depth-first from `mainRelative`.
 * Missing files are listed but not followed. Cycles are skipped.
 */
export async function* walkTypstProject(
  mainRelative: string,
  readContent: (relativePath: string) => Promise<string | undefined>,
  limits: TypstProjectLimits = {},
): AsyncGenerator<{ path: string; content: string | undefined }> {
  const pending = [mainRelative];
  const visited = new Set<string>();
  const maxFiles = limits.maxFiles ?? MAX_TYPST_PROJECT_FILES;
  const maxChars = limits.maxChars ?? MAX_TYPST_PROJECT_CHARS;
  let charsRead = 0;

  while (pending.length) {
    const path = pending.pop()!;
    if (visited.has(path)) continue;
    if (visited.size >= maxFiles) {
      throw new Error(`Typst project contains more than ${maxFiles} files`);
    }
    visited.add(path);
    const content = await readContent(path);
    charsRead += content?.length ?? 0;
    if (charsRead > maxChars) {
      throw new Error(`Typst project exceeds ${maxChars} characters`);
    }
    yield { path, content };
    if (!content) continue;
    // Push in reverse so the first include is visited before its siblings.
    for (const include of typstIncludesIn(content).reverse()) {
      const resolved = resolveTypstInclude(path, include.path);
      if (resolved !== undefined) pending.push(resolved);
    }
  }
}

/**
 * Returns unique outgoing includes in first-occurrence order.
 */
export function outgoingTypstIncludes(
  source: string,
  fromRelative: string,
): OutgoingTypstInclude[] {
  const seen = new Set<string>();
  const outgoing: OutgoingTypstInclude[] = [];
  for (const include of typstIncludesIn(source)) {
    const resolved = resolveTypstInclude(fromRelative, include.path);
    const key = (resolved ?? include.path).toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    outgoing.push({ target: include.path, path: resolved });
  }
  return outgoing;
}

/**
 * Returns includes in other notes that resolve to `currentRelative`.
 */
export function incomingTypstIncludes(
  currentRelative: string,
  notes: readonly ProjectNote[],
): SearchHit[] {
  return incomingReferences(currentRelative, notes, typstIncludesIn, (path, include) =>
    resolveTypstInclude(path, include.path),
  );
}

/**
 * Appends `#include "path"` for `includeRelative` unless the main file already
 * includes it. `fromRelative` is the main document's project-relative path.
 */
export function appendTypstInclude(
  source: string,
  fromRelative: string,
  includeRelative: string,
): string {
  const already = typstIncludesIn(source).some(
    (include) => resolveTypstInclude(fromRelative, include.path) === includeRelative,
  );
  if (already) {
    return source;
  }
  const arg = relativeTypstIncludePath(fromRelative, includeRelative);
  if (arg === undefined) {
    return source;
  }
  const line = `#include "${arg}"`;
  if (source.length === 0) {
    return `${line}\n`;
  }
  if (source.endsWith("\n")) {
    return `${source}${line}\n`;
  }
  return `${source}\n${line}\n`;
}

/**
 * Returns the include argument from `fromRelative` to `toRelative`.
 */
function relativeTypstIncludePath(
  fromRelative: string,
  toRelative: string,
): string | undefined {
  const fromDir = dirName(fromRelative);
  const fromParts = fromDir === "" ? [] : fromDir.split("/");
  const toParts = toRelative.split("/").filter(Boolean);
  const toFile = toParts.pop();
  if (toFile === undefined) {
    return undefined;
  }
  let shared = 0;
  while (
    shared < fromParts.length &&
    shared < toParts.length &&
    fromParts[shared] === toParts[shared]
  ) {
    shared += 1;
  }
  const ups = fromParts.length - shared;
  const downs = toParts.slice(shared);
  return [...Array<string>(ups).fill(".."), ...downs, toFile].join("/");
}
