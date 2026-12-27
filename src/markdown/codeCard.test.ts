import { expect, it } from "vitest";
import { codeCard } from "./codeCard";

it("highlights Go without treating comment markers inside a string as comments or losing text", () => {
  const source = 'func main() {\n  url := "https://example.org" // docs\n}\n';
  const { lines } = codeCard("go", source);
  expect(
    lines.map((line) => line.spans.map((s) => s.text).join("")).join("\n"),
  ).toBe(source.trimEnd());
  expect(lines[1].spans).toContainEqual({
    kind: "string",
    text: '"https://example.org"',
  });
  expect(lines[1].spans).toContainEqual({ kind: "comment", text: "// docs" });
});
