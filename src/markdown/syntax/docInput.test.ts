import { Text } from "@codemirror/state";
import { expect, it } from "vitest";
import { DocInput } from "./docInput";

it("masks frontmatter while preserving offsets across forward and backward parser reads", () => {
  const metadata = "---\nname: 📄\n---\n";
  const source = metadata + "# Heading\n\nbody";
  const input = new DocInput(Text.of(source.split("\n")), metadata.length);
  const expected =
    metadata.replace(/[^\n]/g, " ") + source.slice(metadata.length);
  for (const pos of [
    0,
    3,
    5,
    metadata.length,
    source.length - 2,
    1,
    metadata.length - 2,
  ]) {
    const chunk = input.chunk(pos);
    expect(chunk).toBe(expected.slice(pos).match(/^\n|^[^\n]+/)?.[0]);
    expect(input.read(pos, pos + chunk.length)).toBe(chunk);
  }
  expect(input.read(3, source.length)).toBe(expected.slice(3));
});
