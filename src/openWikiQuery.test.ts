import { expect, it } from "vitest";
import { openWikiQuery } from "./openWikiQuery";

it("scopes completion to the current unfinished link even if a later link closes", () => {
  for (const suffix of [" [[Other]]", "\nlater [[Other]]"]) {
    const prefix = "first\n[[Done]] and [[Ne";
    expect(openWikiQuery(prefix + suffix, prefix.length)).toEqual({
      from: prefix.indexOf("[[Ne"),
      query: "Ne",
    });
  }
});

it("suppresses completion inside closed links, aliases and multiline queries", () => {
  expect(openWikiQuery("[[Note]]", 5)).toBeUndefined();
  for (const text of [
    "[[Note|text",
    "[[Note\nmore",
    "[[Note]] more",
    "[[No[te",
  ]) {
    expect(openWikiQuery(text, text.length)).toBeUndefined();
  }
});
