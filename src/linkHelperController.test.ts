import { describe, expect, it } from "vitest";
import type { LinkHelperBinding, LinkHelperItem } from "./linkHelper";
import { bindLinkHelperController, type LinkHelperEditor } from "./linkHelperController";

type FakeView = LinkHelperBinding & { shown: string[][]; pick: (item: LinkHelperItem) => void };

function setup(text: string, files = ["Alpha.md", "Beta.md"]) {
  let doc = text;
  let caret = text.length;
  const editor: LinkHelperEditor = {
    getParserMode: () => "markdownEdit",
    isSelectionEmpty: () => true,
    getDocument: () => doc,
    getCaretOffset: () => caret,
    replaceRange: (from, to, insert) => {
      doc = doc.slice(0, from) + insert + doc.slice(to);
      caret = from + insert.length;
    },
  };
  let open = false;
  let current: LinkHelperItem[] = [];
  let view!: FakeView;
  const controller = bindLinkHelperController({
    editor,
    hasProject: () => true,
    listFiles: async () => files,
    anchor: () => ({ left: 0, top: 0 }),
    createView: (onPick) => {
      view = {
        shown: [],
        pick: onPick,
        show: ({ items }) => {
          open = true;
          current = items;
          view.shown.push(items.map((item) => item.id));
        },
        hide: () => {
          open = false;
        },
        setActive: (index) => index,
        isOpen: () => open,
        activeItem: () => current[0],
      };
      return view;
    },
  });
  return { controller, view: () => view, doc: () => doc };
}

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe("bindLinkHelperController", () => {
  it("shows fuzzy matches for an open wiki link and inserts the pick", async () => {
    const h = setup("See [[al");
    h.controller.sync();
    await flush();
    expect(h.view().shown.at(-1)).toEqual(["Alpha.md"]);
    expect(h.controller.handleKey("Enter")).toBe(true);
    expect(h.doc()).toBe("See [[Alpha]]");
  });

  it("stays dismissed after Escape until the caret leaves that link", async () => {
    const h = setup("See [[al");
    h.controller.sync();
    await flush();
    expect(h.controller.handleKey("Escape")).toBe(true);
    h.controller.sync();
    await flush();
    expect(h.view().isOpen()).toBe(false);
  });

  it("ignores keys while closed", () => {
    const h = setup("plain text");
    h.controller.sync();
    expect(h.controller.handleKey("Enter")).toBe(false);
  });
});
