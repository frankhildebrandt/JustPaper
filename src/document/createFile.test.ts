import { writeTextFile } from "@tauri-apps/plugin-fs";
import { beforeEach, expect, it, vi } from "vitest";
import { harness } from "./harness.testkit";
import { createTauriPorts } from "./tauriPorts";

vi.mock("@tauri-apps/plugin-fs");

const NOTE = "/p/note.md";
const refusal = (reason: string): string => `failed to open file at path: ${NOTE} with error: ${reason}`;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("localStorage", {});
  return () => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  };
});

it.each(["File exists (os error 17)", "Die Datei ist vorhanden. (os error 80)"])(
  "creates files exclusively and accepts one that is there: %s",
  async (reason) => {
    vi.mocked(writeTextFile).mockRejectedValueOnce(refusal(reason));
    await expect(createTauriPorts().fs.createFile(NOTE)).resolves.toBeUndefined();
    expect(writeTextFile).toHaveBeenLastCalledWith(NOTE, "", { createNew: true });
  },
);

it("reports any other failure to create a file", async () => {
  const error = refusal("Permission denied (os error 13)");
  vi.mocked(writeTextFile).mockRejectedValueOnce(error);
  await expect(createTauriPorts().fs.createFile(NOTE)).rejects.toBe(error);
});

it("does not empty a linked note that was wrongly taken for missing", async () => {
  const h = await harness({ "/p/a.md": "", [NOTE]: "kept" }, { root: "/p", lastFile: "/p/a.md" });
  h.ports.projectFiles = ["a.md"];
  vi.spyOn(h.ports.fs, "exists").mockResolvedValue(false);
  await h.doc.followWiki("note");
  expect(h.doc.path()).toBe(NOTE);
  expect(h.ports.fs.files.get(NOTE)?.text).toBe("kept");
});
