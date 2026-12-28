import { expect, it } from "vitest";
import type { DocumentBinding } from "./document";
import type { PaletteBinding, PaletteItem, PaletteOpenOptions } from "./palette";
import { bindProjectCommands } from "./projectCommands";

/** Opens the file search of a project and returns what it offers. */
async function quickOpenItems(typstMain: string | null): Promise<string[]> {
  let load: PaletteOpenOptions["load"] = () => [];
  const paperDoc = {
    projectRoot: () => "/p",
    typstMain: () => typstMain,
    listFiles: async () => ["main.typ"],
    listAssets: async () => ["other.lua", "scan.pdf"],
    tagsFor: () => [],
  } as Partial<DocumentBinding> as DocumentBinding;
  const palette = {
    open: (options) => {
      load = options.load;
    },
  } as Partial<PaletteBinding> as PaletteBinding;
  bindProjectCommands(paperDoc, { getDocument: () => "" }, palette, () => undefined).quickOpen();
  return (await load("")).map((item: PaletteItem) => item.id);
}

it("offers source files of a folder, but only the include graph of a Typst project", async () => {
  expect(await quickOpenItems(null)).toEqual(["main.typ", "other.lua"]);
  expect(await quickOpenItems("/p/main.typ")).toEqual(["main.typ"]);
});
