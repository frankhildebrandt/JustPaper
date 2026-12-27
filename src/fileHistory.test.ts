import { describe, expect, it } from "vitest";
import {
  createFileHistory,
  goBack,
  goForward,
  recordVisit,
  renameInHistory,
} from "./fileHistory";

describe("goBack", () => {
  it("walks several hops and can return via forward", () => {
    let history = createFileHistory();
    history = recordVisit(history, "/a.md");
    history = recordVisit(history, "/b.md");
    const first = goBack(history, "/c.md");
    expect(first?.path).toBe("/b.md");
    const second = goBack(first!.history, "/b.md");
    expect(second?.path).toBe("/a.md");
    expect(second?.history.back).toEqual([]);
    const forward = goForward(second!.history, "/a.md");
    expect(forward?.path).toBe("/b.md");
  });

  it("allows going back from an untitled buffer without parking it", () => {
    const history = recordVisit(createFileHistory(), "/a.md");
    const hop = goBack(history, null);
    expect(hop?.path).toBe("/a.md");
    expect(hop?.history.forward).toEqual([]);
  });
});

describe("goForward", () => {
  it("is empty after a new visit", () => {
    let history = createFileHistory();
    history = recordVisit(history, "/a.md");
    const back = goBack(history, "/b.md");
    history = recordVisit(back!.history, "/b.md");
    expect(goForward(history, "/c.md")).toBeUndefined();
  });
});

describe("renameInHistory", () => {
  it("maps renamed entries on both stacks", () => {
    expect(
      renameInHistory(
        { back: ["/a.md", "/old.md"], forward: ["/old.md", "/c.md"] },
        "/old.md",
        "/new.md",
      ),
    ).toEqual({ back: ["/a.md", "/new.md"], forward: ["/new.md", "/c.md"] });
  });

  it("collapses adjacent duplicates created by the rename", () => {
    expect(
      renameInHistory(
        { back: ["/new.md", "/old.md", "/b.md"], forward: [] },
        "/old.md",
        "/new.md",
      ),
    ).toEqual({ back: ["/new.md", "/b.md"], forward: [] });
  });
});
