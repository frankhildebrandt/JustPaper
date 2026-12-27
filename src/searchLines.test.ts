import { expect, it } from "vitest";
import { searchLines } from "./searchLines";

it("returns the first 200 matching lines with their original case, numbering and no CRLF", () => {
  const source = "intro\r\n" + "Needle here\r\n".repeat(201);
  expect(searchLines(source, "  ")).toEqual([]);
  const hits = searchLines(source, "needle");
  expect(hits).toHaveLength(200);
  expect(hits[0]).toEqual({ line: 2, text: "Needle here" });
  expect(hits.at(-1)).toEqual({ line: 201, text: "Needle here" });
});
