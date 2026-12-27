import { expect, it } from "vitest";
import { extractFrontmatterTags } from "./frontmatterTags";

it("keeps unique top-level tags across scalar, flow and block lists in a CRLF note", () => {
  const source = [
    "---",
    "meta:",
    "  tags: [nested]",
    "tag: inbox",
    'tags: ["#inbox", "red, blue"]',
    "---suffix: not a fence",
    "tags:",
    "  - work # comment",
    "  - '#draft'",
    "---",
    "tags: body",
  ].join("\r\n");
  expect(extractFrontmatterTags(source)).toEqual([
    "inbox",
    "red, blue",
    "work",
    "draft",
  ]);
});

it("ignores unclosed fences and fences after the first line", () => {
  expect(extractFrontmatterTags("---\ntags: [private]\n---suffix")).toEqual([]);
  expect(extractFrontmatterTags("text\n---\ntag: x\n---")).toEqual([]);
});
