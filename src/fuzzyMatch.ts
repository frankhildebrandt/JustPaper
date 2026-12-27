import { baseName } from "./projectPath";

const WORD_SEPARATOR = /[\s\-_./\\]/;

type NoteTags = {
  path: string;
  tags?: readonly string[];
};

type NoteMatch = {
  path: string;
  matchedTags: string[];
};

type RankedPath = { path: string; score: number };

function byRank(a: RankedPath, b: RankedPath): number {
  return a.score === b.score ? a.path.localeCompare(b.path) : a.score - b.score;
}

/**
 * Filters and ranks project-relative paths by a fuzzy query. Every
 * whitespace-separated token must match as a subsequence; basename,
 * basename-prefix and word-start hits rank first.
 */
export function fuzzyMatch(files: readonly string[], query: string): string[] {
  const tokens = queryTokens(query);
  if (tokens.length === 0) {
    return [...files];
  }
  const scored: RankedPath[] = [];
  for (const path of files) {
    const score = matchScore(path, tokens);
    if (score === undefined) {
      continue;
    }
    scored.push({ path, score });
  }
  return scored.sort(byRank).map((entry) => entry.path);
}

/**
 * Filters notes by path or tag, attaching only the tags that matched the query.
 * Paths are ranked like `fuzzyMatch`.
 */
export function fuzzyMatchNotes(files: readonly NoteTags[], query: string): NoteMatch[] {
  const tokens = queryTokens(query);
  if (tokens.length === 0) {
    return files.map((file) => ({ path: file.path, matchedTags: [] }));
  }
  const tagQuery = query.toLowerCase().replace(/^#/, "");
  const hits: (RankedPath & NoteMatch)[] = [];
  for (const { path, tags } of files) {
    const matchedTags =
      tags && tagQuery ? tags.filter((tag) => isSubsequence(tag.toLowerCase(), tagQuery)) : [];
    const score = matchScore(path, tokens);
    if (score === undefined && matchedTags.length === 0) continue;
    // A tag-only hit comes after every path hit.
    hits.push({ path, matchedTags, score: score ?? Infinity });
  }
  return hits.sort(byRank).map(({ path, matchedTags }) => ({ path, matchedTags }));
}

/**
 * Filters `items` by fuzzy subsequence tokens, preserving original order.
 */
export function filterByQuery<T>(
  items: readonly T[],
  query: string,
  haystack: (item: T) => string,
): T[] {
  const tokens = queryTokens(query);
  if (tokens.length === 0) {
    return [...items];
  }
  return items.filter((item) => {
    const text = haystack(item).toLowerCase();
    return tokens.every((token) => isSubsequence(text, token));
  });
}

function queryTokens(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

/**
 * Returns a rank for `path` (lower is better), or undefined if any token
 * misses.
 */
function matchScore(path: string, tokens: readonly string[]): number | undefined {
  const haystack = path.toLowerCase();
  if (!tokens.every((token) => isSubsequence(haystack, token))) return undefined;
  const base = baseName(haystack);
  let score = path.length / 1000;
  for (const token of tokens) {
    const basenamePenalty = isSubsequence(base, token) ? 0 : 2;
    const consecutive = haystack.includes(token) ? 0 : 1;
    score += basenamePenalty + consecutive + wordStartPenalty(haystack, base, token);
  }
  return score;
}

/**
 * Prefers a basename prefix, then a hit at a word start, over an inner hit.
 */
function wordStartPenalty(haystack: string, base: string, token: string): number {
  if (base.startsWith(token)) {
    return 0;
  }
  return occursAtWordStart(haystack, token) ? 0.5 : 1;
}

function occursAtWordStart(haystack: string, token: string): boolean {
  let at = haystack.indexOf(token);
  while (at !== -1) {
    if (at === 0 || WORD_SEPARATOR.test(haystack[at - 1])) {
      return true;
    }
    at = haystack.indexOf(token, at + 1);
  }
  return false;
}

function isSubsequence(haystack: string, needle: string): boolean {
  let from = 0;
  for (const char of needle) {
    const at = haystack.indexOf(char, from);
    if (at === -1) {
      return false;
    }
    from = at + 1;
  }
  return true;
}
