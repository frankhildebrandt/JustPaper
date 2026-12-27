import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("pins remote actions to immutable commits in every workflow", () => {
  const directory = ".github/workflows";
  const workflows = readdirSync(directory).filter((file) =>
    /\.ya?ml$/.test(file),
  );
  for (const file of workflows) {
    const source = readFileSync(`${directory}/${file}`, "utf8");
    for (const [, action] of source.matchAll(
      /^\s*(?:-\s*)?uses:\s*["']?([^\s"'#]+)/gm,
    )) {
      if (!action.startsWith("./"))
        expect(action, file).toMatch(/@[0-9a-f]{40}$/);
    }
  }
});
