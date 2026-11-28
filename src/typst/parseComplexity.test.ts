import { describe, expect, it } from "vitest";
import { parseTypst } from "./parse";

const BUDGET_MS = 250;

function timeParse(source: string): number {
  const started = performance.now();
  parseTypst(source);
  return performance.now() - started;
}

function nested(depth: number, closed: boolean): string {
  return "#a[".repeat(depth) + "x" + (closed ? "]".repeat(depth) : "");
}

describe("parseTypst complexity", () => {
  it("parses deeply nested content blocks without exponential blow-up", () => {
    expect(timeParse(nested(40, true))).toBeLessThan(BUDGET_MS);
  });

  it("parses deeply nested unclosed content blocks without exponential blow-up", () => {
    expect(timeParse(nested(40, false))).toBeLessThan(BUDGET_MS);
  });

  it("parses nested named table cells without exponential blow-up", () => {
    const cell = (inner: string): string => `#table(columns: 1, header: [${inner}])`;
    let source = "x";
    for (let level = 0; level < 30; level += 1) {
      source = cell(source);
    }
    expect(timeParse(source)).toBeLessThan(BUDGET_MS);
  });

  it("keeps the nested structure intact", () => {
    const [block] = parseTypst("#a[#b[x]] y");
    const outer = block.kind === "paragraph" ? block.children[0] : undefined;
    expect(outer?.kind).toBe("hash");
    if (outer?.kind !== "hash") {
      return;
    }
    expect(outer.to).toBe(9);
    expect(outer.children[0]).toMatchObject({ kind: "hash", from: 3, to: 8 });
  });
});
