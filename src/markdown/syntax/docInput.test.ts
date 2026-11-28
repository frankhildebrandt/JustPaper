import { Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { DocInput } from "./docInput";

describe("DocInput", () => {
  const doc = Text.of(["first", "second", "third"]);

  it("serves line chunks and the breaks between them", () => {
    const input = new DocInput(doc);
    expect(input.length).toBe(18);
    expect(input.chunk(0)).toBe("first");
    expect(input.chunk(5)).toBe("\n");
    expect(input.chunk(8)).toBe("cond");
    expect(input.chunk(2)).toBe("rst");
  });

  it("reads ranges inside and across chunks", () => {
    const input = new DocInput(doc);
    input.chunk(6);
    expect(input.read(8, 10)).toBe("co");
    expect(input.read(3, 14)).toBe("st\nsecond\nt");
  });
});
