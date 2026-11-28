export type LinkTail = {
  /** Destination range; empty for `[a]()`. Angle brackets are included. */
  url: { from: number; to: number };
  title: { from: number; to: number } | undefined;
  /** Offset just past the closing `)`. */
  to: number;
};

const TITLE_CLOSE: Record<string, string> = { '"': '"', "'": "'", "(": ")" };

/**
 * Parses the CommonMark inline-link tail `(dest "title")` whose `(` sits at
 * `open` in `text`. Bare destinations may contain balanced parentheses and
 * backslash escapes; `<…>` destinations may contain spaces.
 */
export function parseLinkTail(text: string, open: number): LinkTail | undefined {
  if (text[open] !== "(") {
    return undefined;
  }
  const urlFrom = skipWhitespace(text, open + 1);
  const urlTo =
    text[urlFrom] === "<"
      ? angleDestinationEnd(text, urlFrom)
      : bareDestinationEnd(text, urlFrom);
  if (urlTo === undefined) {
    return undefined;
  }
  const afterUrl = skipWhitespace(text, urlTo);
  const title =
    afterUrl > urlTo ? linkTitleRange(text, afterUrl) : undefined;
  const close = title ? skipWhitespace(text, title.to) : afterUrl;
  if (text[close] !== ")") {
    return undefined;
  }
  return { url: { from: urlFrom, to: urlTo }, title, to: close + 1 };
}

/**
 * End of a `<…>` destination, or undefined when it is not closed on its line.
 */
function angleDestinationEnd(text: string, from: number): number | undefined {
  for (let pos = from + 1; pos < text.length; pos += 1) {
    const char = text[pos];
    if (char === "\\") {
      pos += 1;
      continue;
    }
    if (char === ">") {
      return pos + 1;
    }
    if (char === "<" || char === "\n") {
      return undefined;
    }
  }
  return undefined;
}

/**
 * End of a bare destination: stops at whitespace or an unbalanced `)`.
 */
function bareDestinationEnd(text: string, from: number): number | undefined {
  let depth = 0;
  let pos = from;
  for (; pos < text.length; pos += 1) {
    const char = text[pos];
    if (isWhitespace(char) || isControl(char)) {
      break;
    }
    if (char === "\\") {
      pos += 1;
      continue;
    }
    if (char === "(") {
      depth += 1;
    } else if (char === ")") {
      if (depth === 0) {
        break;
      }
      depth -= 1;
    }
  }
  return depth === 0 ? Math.min(pos, text.length) : undefined;
}

/**
 * Range of a quoted or parenthesised link title starting at `from`.
 */
function linkTitleRange(
  text: string,
  from: number,
): { from: number; to: number } | undefined {
  const close = TITLE_CLOSE[text[from]];
  if (close === undefined) {
    return undefined;
  }
  for (let pos = from + 1; pos < text.length; pos += 1) {
    if (text[pos] === "\\") {
      pos += 1;
      continue;
    }
    if (text[pos] === close) {
      return { from, to: pos + 1 };
    }
  }
  return undefined;
}

/** First offset at or after `from` that is not whitespace. */
function skipWhitespace(text: string, from: number): number {
  let pos = from;
  while (pos < text.length && isWhitespace(text[pos])) {
    pos += 1;
  }
  return pos;
}

/** Spaces, tabs and line endings. */
function isWhitespace(char: string): boolean {
  return char === " " || char === "\t" || char === "\n" || char === "\r";
}

/** ASCII control characters, which end a bare destination. */
function isControl(char: string): boolean {
  return char.charCodeAt(0) < 0x20;
}
