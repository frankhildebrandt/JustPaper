import type { ProjectNote, SearchHit } from "./document/types";
import { incomingReferences } from "./searchLines";
import { codeRangeAt, codeRanges } from "./codeRanges";
import { hasFileExtension, isNotePath, noteStem } from "./filename";
import {
  baseName,
  dirName,
  joinRoot,
  normalizeFsPath,
  normalizeProjectRelative,
  relativeFromRoot,
} from "./projectPath";

type WikiLink = {
  target: string;
  alias: string | undefined;
  from: number;
  to: number;
};

type OutgoingWikiLink = {
  target: string;
  alias: string | undefined;
  path: string | undefined;
};

/**
 * Parses a `[[target]]` or `[[target|alias]]` starting at `from`.
 */
export function parseWikiLink(
  source: string,
  from: number,
): WikiLink | undefined {
  if (!source.startsWith("[[", from)) {
    return undefined;
  }
  const innerFrom = from + 2;
  const close = findWikiClose(source, innerFrom);
  if (close === undefined) {
    return undefined;
  }
  const inner = source.slice(innerFrom, close);
  if (inner.length === 0) {
    return undefined;
  }
  const pipe = inner.indexOf("|");
  const target = (pipe === -1 ? inner : inner.slice(0, pipe)).trim();
  const alias =
    pipe === -1 ? undefined : inner.slice(pipe + 1).trim() || undefined;
  if (target.length === 0) {
    return undefined;
  }
  return { target, alias, from, to: close + 2 };
}

function findWikiClose(source: string, from: number): number | undefined {
  for (let cursor = from; cursor < source.length; cursor += 1) {
    if (source[cursor] === "[") {
      return undefined;
    }
    if (source[cursor] === "]" && source[cursor + 1] === "]") {
      return cursor;
    }
  }
  return undefined;
}

/**
 * Returns the wiki link whose range contains `offset`.
 */
export function wikiLinkAt(
  source: string,
  offset: number,
): WikiLink | undefined {
  for (const link of wikiLinksIn(source)) {
    if (offset >= link.from && offset <= link.to) {
      return link;
    }
  }
  return undefined;
}

/**
 * Returns every wiki link in `source`, skipping inline code and fenced blocks.
 */
export function wikiLinksIn(source: string): WikiLink[] {
  const links: WikiLink[] = [];
  const code = codeRanges(source);
  let cursor = 0;
  while (cursor < source.length) {
    const open = source.indexOf("[[", cursor);
    if (open === -1) {
      break;
    }
    const inCode = codeRangeAt(code, open);
    if (inCode) {
      cursor = inCode.to;
      continue;
    }
    const link = parseWikiLink(source, open);
    if (!link) {
      cursor = open + 2;
      continue;
    }
    links.push(link);
    cursor = link.to;
  }
  return links;
}

/**
 * Returns unique outgoing wiki targets in first-occurrence order.
 * `fromPath` is the current note's project-relative path; ambiguous names
 * prefer a match in its folder.
 */
export function outgoingWikiLinks(
  source: string,
  files: readonly string[],
  assets: readonly string[] = [],
  fromPath?: string,
): OutgoingWikiLink[] {
  const seen = new Set<string>();
  const outgoing: OutgoingWikiLink[] = [];
  for (const link of wikiLinksIn(source)) {
    const key = link.target.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    outgoing.push({
      target: link.target,
      alias: link.alias,
      path: resolveWikiLink(link.target, files, assets, fromPath),
    });
  }
  return outgoing;
}

/**
 * Returns wiki links in other notes that resolve to `currentRelative`,
 * resolving each link from the folder of the note that contains it.
 */
export function incomingWikiLinks(
  currentRelative: string,
  notes: readonly ProjectNote[],
  files: readonly string[],
): SearchHit[] {
  return incomingReferences(currentRelative, notes, wikiLinksIn, (path, link) =>
    resolveWikiLink(link.target, files, [], path),
  );
}

/**
 * Returns whether a wiki target names a non-note file such as a PDF.
 */
export function isWikiAssetTarget(target: string): boolean {
  const base = baseName(target);
  return hasFileExtension(base) && !isNotePath(base);
}

/**
 * Returns the project-relative path of an existing file for `target`.
 * Notes win over attachments; `[[scan]]` matches `scan.pdf` only when no note exists.
 * A target with an extension prefers the file of exactly that name, one with a
 * folder starts at the project root, also `./Note`. Ambiguous names prefer a
 * match in the folder of `fromPath` (the linking note's project-relative
 * path), then the shortest path.
 */
export function resolveWikiLink(
  target: string,
  files: readonly string[],
  assets: readonly string[] = [],
  fromPath?: string,
): string | undefined {
  const near = fromPath === undefined ? undefined : dirName(fromPath);
  const note = matchWiki(target, files, noteStem, near);
  if (note !== undefined) {
    return note;
  }
  const named = matchWiki(target, assets, noteStem, near);
  if (named !== undefined) {
    return named;
  }
  if (isWikiAssetTarget(target)) {
    return undefined;
  }
  return matchWiki(target, assets, stripExtension, near);
}

/**
 * Returns the shortest target that leads from the note `fromPath` to exactly
 * `path`: without its extension, with it, or from the project root.
 */
export function wikiTargetFor(
  path: string,
  files: readonly string[],
  fromPath?: string,
): string {
  const targets = [noteStem(path), path, `./${path}`];
  return targets.find((target) => resolveWikiLink(target, files, [], fromPath) === path) ?? path;
}

function matchWiki(
  target: string,
  files: readonly string[],
  stem: (path: string) => string,
  nearDir: string | undefined,
): string | undefined {
  const fromRoot = normalizeFsPath(target).includes("/");
  const name = (fromRoot ? normalizeProjectRelative(target) : target)?.toLowerCase();
  if (name === undefined) {
    return undefined;
  }
  const nameOf = (file: string) => (fromRoot ? normalizeFsPath(file) : baseName(file));
  const matches = files.filter((file) => stem(nameOf(file)).toLowerCase() === noteStem(name));
  const exact = matches.filter((file) => nameOf(file).toLowerCase() === name);
  return closestMatch(exact.length > 0 ? exact : matches, nearDir);
}

/**
 * Picks a match in `nearDir` first, otherwise the shortest path.
 */
function closestMatch(
  matches: readonly string[],
  nearDir: string | undefined,
): string | undefined {
  const sorted = [...matches].sort(
    (a, b) => a.length - b.length || a.localeCompare(b),
  );
  return sorted.find((file) => dirName(file) === nearDir) ?? sorted[0];
}

/**
 * Returns the absolute path to create for an unresolved wiki target.
 */
export function wikiCreatePath(
  target: string,
  projectRoot: string,
  currentPath: string | null,
): string | undefined {
  const safeTarget = normalizeProjectRelative(target);
  if (!safeTarget) return undefined;
  const relative = withMarkdownExtension(safeTarget);
  if (
    currentPath &&
    !normalizeFsPath(target).includes("/") &&
    relativeFromRoot(projectRoot, currentPath)
  ) {
    return joinRoot(dirName(currentPath), relative);
  }
  return joinRoot(projectRoot, relative);
}

function withMarkdownExtension(target: string): string {
  if (isNotePath(target) || isWikiAssetTarget(target)) {
    return target;
  }
  return `${target}.md`;
}

function stripExtension(path: string): string {
  return path.replace(/\.[^./]+$/, "");
}
