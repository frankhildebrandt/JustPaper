import { describe, expect, it } from "vitest";
import { parseLinkTail, parseSpacedImageTail } from "./linkTail";

function url(text: string): string | undefined {
  const tail = parseLinkTail(text, 0);
  return tail && text.slice(tail.url.from, tail.url.to);
}

describe("parseLinkTail", () => {
  it("parses a bare destination up to the closing parenthesis", () => {
    expect(parseLinkTail("(https://x) rest", 0)).toEqual({
      url: { from: 1, to: 10 },
      title: undefined,
      to: 11,
    });
  });

  it("keeps balanced parentheses inside the destination", () => {
    expect(url("(https://x/a_(b))")).toBe("https://x/a_(b)");
    expect(url("(https://x/a_(b)")).toBeUndefined();
  });

  it("accepts escapes, brackets and angle-bracket destinations", () => {
    expect(url("(a\\)b)")).toBe("a\\)b");
    expect(url("(http://[::1]/x)")).toBe("http://[::1]/x");
    expect(url("(<my file.png>)")).toBe("<my file.png>");
  });

  it("parses an optional title separated by whitespace", () => {
    expect(parseLinkTail('(pic.png "A title")', 0)).toEqual({
      url: { from: 1, to: 8 },
      title: { from: 9, to: 18 },
      to: 19,
    });
  });

  it("allows an empty destination and rejects spaces in bare ones", () => {
    expect(url("()")).toBe("");
    expect(parseLinkTail("(my file.png)", 0)).toBeUndefined();
    expect(parseLinkTail("x", 0)).toBeUndefined();
  });
});

describe("parseSpacedImageTail", () => {
  it("takes everything up to the matching parenthesis as the path", () => {
    expect(parseSpacedImageTail("(my pic.png) x", 0)).toEqual({
      url: { from: 1, to: 11 },
      title: undefined,
      to: 12,
    });
  });

  it("splits off a trailing quoted title and trims whitespace", () => {
    expect(parseSpacedImageTail('( my pic.png "A title" )', 0)).toEqual({
      url: { from: 2, to: 12 },
      title: { from: 13, to: 22 },
      to: 24,
    });
  });

  it("rejects unclosed, multi-line, and empty destinations", () => {
    expect(parseSpacedImageTail("(my pic.png", 0)).toBeUndefined();
    expect(parseSpacedImageTail("(my\npic.png)", 0)).toBeUndefined();
    expect(parseSpacedImageTail("(  )", 0)).toBeUndefined();
  });
});
