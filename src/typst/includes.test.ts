import { describe, expect, it } from "vitest";
import {
  appendTypstInclude,
  walkTypstProject,
  incomingTypstIncludes,
  outgoingTypstIncludes,
  resolveTypstInclude,
  typstIncludesIn,
} from "./includes";

describe("typstIncludesIn", () => {
  it("reads the parenthesized include form", () => {
    expect(
      typstIncludesIn('#include("layout.typ")').map((include) => include.path),
    ).toEqual(["layout.typ"]);
  });

  it("ignores includes in comments and raw fences", () => {
    const source = [
      '// #include "skipped.typ"',
      "```",
      '#include "fenced.typ"',
      "```",
      '#include "kept.typ"',
    ].join("\n");
    expect(typstIncludesIn(source).map((include) => include.path)).toEqual([
      "kept.typ",
    ]);
  });
});

describe("resolveTypstInclude", () => {
  it("resolves a nested include relative to the including file", () => {
    expect(resolveTypstInclude("kapitel/a.typ", "shared.typ")).toBe(
      "kapitel/shared.typ",
    );
  });

  it("normalizes parent segments that stay inside the project", () => {
    expect(resolveTypstInclude("kapitel/a.typ", "../layout.typ")).toBe(
      "layout.typ",
    );
  });

  it("rejects paths that leave the project root", () => {
    expect(resolveTypstInclude("main.typ", "../secret.typ")).toBeUndefined();
    expect(resolveTypstInclude("kapitel/a.typ", "../../x.typ")).toBeUndefined();
  });
});

describe("walkTypstProject", () => {
  const files = new Map([
    [
      "main.typ",
      '#include "layout.typ"\n#include "kapitel/00.typ"\n#include "missing.typ"',
    ],
    ["layout.typ", '#include "main.typ"\n#include "fonts.typ"'],
    ["fonts.typ", "= Fonts"],
    ["kapitel/00.typ", '#include "shared.typ"\n#include "../fonts.typ"'],
    ["kapitel/shared.typ", "= Shared"],
  ]);

  async function paths(limits?: Parameters<typeof walkTypstProject>[2]) {
    const result: string[] = [];
    for await (const file of walkTypstProject(
      "main.typ",
      async (path) => files.get(path),
      limits,
    )) {
      result.push(file.path);
    }
    return result;
  }

  it("visits includes once in depth-first order across cycles and missing files", async () => {
    expect(await paths()).toEqual([
      "main.typ",
      "layout.typ",
      "fonts.typ",
      "kapitel/00.typ",
      "kapitel/shared.typ",
      "missing.typ",
    ]);
  });

  it("enforces file count and cumulative content budgets independently", async () => {
    await expect(paths({ maxFiles: 2 })).rejects.toThrow("more than 2 files");
    const limit = files.get("main.typ")!.length + 1;
    await expect(paths({ maxChars: limit })).rejects.toThrow(
      `exceeds ${limit} characters`,
    );
  });
});

describe("outgoingTypstIncludes", () => {
  it("lists unique targets in first-occurrence order", () => {
    expect(
      outgoingTypstIncludes(
        '#include "layout.typ"\n#include "layout.typ"\n#include "kapitel/00.typ"\n',
        "main.typ",
      ),
    ).toEqual([
      { target: "layout.typ", path: "layout.typ" },
      { target: "kapitel/00.typ", path: "kapitel/00.typ" },
    ]);
  });
});

describe("incomingTypstIncludes", () => {
  it("lists other files whose includes resolve to the current file", () => {
    expect(
      incomingTypstIncludes("kapitel/00.typ", [
        {
          path: "main.typ",
          content: '#include "kapitel/00.typ"\n',
        },
        {
          path: "kapitel/00.typ",
          content: "self\n",
        },
        {
          path: "layout.typ",
          content: "= Layout\n",
        },
      ]),
    ).toEqual([
      {
        path: "main.typ",
        line: 1,
        text: '#include "kapitel/00.typ"',
      },
    ]);
  });
});

describe("appendTypstInclude", () => {
  it("does not duplicate an include that already resolves to the file", () => {
    expect(
      appendTypstInclude('#include "./Hello.typ"\n', "main.typ", "Hello.typ"),
    ).toBe('#include "./Hello.typ"\n');
  });

  it("adds a newline before the include when the file has none", () => {
    expect(
      appendTypstInclude('#include "layout.typ"', "main.typ", "Hello.typ"),
    ).toBe('#include "layout.typ"\n#include "Hello.typ"\n');
  });
});

describe("resolveTypstInclude from the project root", () => {
  it("resolves a leading slash against the project root", () => {
    expect(resolveTypstInclude("kapitel/a.typ", "/chapters/intro.typ")).toBe(
      "chapters/intro.typ",
    );
  });

  it("rejects a root path that escapes the project", () => {
    expect(resolveTypstInclude("main.typ", "/../x.typ")).toBeUndefined();
  });
});
