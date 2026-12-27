import { describe, expect, it } from "vitest";
import { parseStoredSession } from "./storedSession";

describe("parseStoredSession", () => {
  it("promotes a legacy caretOffset onto the last file", () => {
    expect(
      parseStoredSession(
        JSON.stringify({
          root: "/vault",
          lastFile: "/vault/Hello.md",
          caretOffset: 9,
        }),
      ),
    ).toEqual({
      root: "/vault",
      lastFile: "/vault/Hello.md",
      carets: { "/vault/Hello.md": 9 },
      typstMain: null,
    });
  });

  it("ignores corrupt payloads", () => {
    expect(parseStoredSession(null)).toBeNull();
    expect(parseStoredSession("{")).toBeNull();
    expect(parseStoredSession(JSON.stringify({ lastFile: 1 }))).toBeNull();
  });
});
