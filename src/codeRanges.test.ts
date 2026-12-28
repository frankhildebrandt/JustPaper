import { expect, it } from "vitest";
import { codeRanges } from "./codeRanges";

it("requires equal backtick runs inline and allows a longer closing fence", () => {
  const source = "a ``b ` c`` d\n````md\n```\ninside\n`````\nafter";
  expect(codeRanges(source).map((r) => source.slice(r.from, r.to))).toEqual([
    "``b ` c``",
    "````md\n```\ninside\n`````\n",
  ]);
});

it("ignores unmatched inline runs across lines and protects an unclosed fence through EOF", () => {
  const source = "a ` b\nc ` d\n```\nopen";
  expect(codeRanges(source)).toEqual([
    { from: source.indexOf("```"), to: source.length },
  ]);
});

it("closes a tilde fence with tildes only", () => {
  const source = "a ~~~ b\n~~~md `x`\n```\n[[inside]]\n~~~\nafter";
  expect(codeRanges(source).map((r) => source.slice(r.from, r.to))).toEqual([
    "~~~md `x`\n```\n[[inside]]\n~~~\n",
  ]);
});
