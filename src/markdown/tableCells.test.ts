import { describe, expect, it } from "vitest";
import { parseMarkdown, type TableBlock } from "./parse";
import { richTableGrid } from "./tableCells";

/**
 * The table block starting at `from` in `doc`, as the editor parses it.
 */
function tableAt(doc: string, from: number): TableBlock | undefined {
  return parseMarkdown(doc).find(
    (block): block is TableBlock => block.kind === "table" && block.from === from,
  );
}


describe("richTableGrid", () => {
  it("keeps plain cells as text nodes", () => {
    const source = "| a | b |\n| --- | --- |\n| 1 | 2 |";
    const table = tableAt(source, 0)!;
    expect(richTableGrid(source, table)).toEqual({
      header: [[{ kind: "text", text: "a" }], [{ kind: "text", text: "b" }]],
      rows: [
        [[{ kind: "text", text: "1" }], [{ kind: "text", text: "2" }]],
      ],
    });
  });

  it("parses inline code and strong inside cells", () => {
    const source =
      "| Feld | Relevanz |\n| --- | --- |\n| `id` | **Delta** |";
    const table = tableAt(source, 0)!;
    expect(richTableGrid(source, table)).toEqual({
      header: [
        [{ kind: "text", text: "Feld" }],
        [{ kind: "text", text: "Relevanz" }],
      ],
      rows: [
        [
          [{ kind: "code", children: [{ kind: "text", text: "id" }] }],
          [
            {
              kind: "strong",
              children: [{ kind: "text", text: "Delta" }],
            },
          ],
        ],
      ],
    });
  });

  it("nests inline code inside strong in a cell", () => {
    const source = "|x|\n|-|\n|**`idoit.info`**|";
    const table = tableAt(source, 0)!;
    expect(richTableGrid(source, table).rows[0][0]).toEqual([
      {
        kind: "strong",
        children: [
          { kind: "code", children: [{ kind: "text", text: "idoit.info" }] },
        ],
      },
    ]);
  });
});
