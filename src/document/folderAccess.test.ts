import { invoke } from "@tauri-apps/api/core";
import { open, rename, watch, type FileHandle } from "@tauri-apps/plugin-fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeContent, createFakePorts } from "./fakePorts.testkit";
import { settle, storedSession } from "./harness.testkit";
import { bindDocument } from "./index";
import { createTauriPorts } from "./tauriPorts";

vi.mock("@tauri-apps/api/core");
vi.mock("@tauri-apps/plugin-fs");

const FOLDER = "/Users/me/Documents";
const NOTE = `${FOLDER}/note.md`;
const REFUSED = `failed to open file at path: ${NOTE} with error: Operation not permitted (os error 1)`;

let answer: () => void;

/** The paths macOS was made to ask about, in order. */
const askedAbout = (): unknown[] =>
  vi.mocked(invoke).mock.calls
    .filter(([command]) => command === "wait_for_access")
    .map(([, args]) => (args as { path: string }).path);

const otherCommands = (): string[] =>
  vi.mocked(invoke).mock.calls.map(([command]) => command).filter((it) => it !== "wait_for_access");

/** A file handle that holds `text`. */
function fileWith(text: string): FileHandle {
  const chunks = [new TextEncoder().encode(text)];
  const read = async (buffer: Uint8Array): Promise<number | null> => {
    const chunk = chunks.shift();
    buffer.set(chunk ?? []);
    return chunk?.length ?? null;
  };
  return { read, close: async () => undefined } as unknown as FileHandle;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("localStorage", {});
  const answered = new Promise<void>((resolve) => {
    answer = resolve;
  });
  vi.mocked(invoke).mockImplementation(async (command) => {
    if (command === "wait_for_access") {
      await answered;
    }
    return [];
  });
  vi.mocked(open).mockImplementation(async () => fileWith("stored"));
  vi.mocked(watch).mockResolvedValue(() => undefined);
  return () => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  };
});

describe("before the file plugin can block the main thread", () => {
  it.each([
    ["reading", NOTE, open, () => createTauriPorts().fs.readText(NOTE)],
    [
      "watching",
      FOLDER,
      watch,
      () => createTauriPorts().fs.watch(FOLDER, { delayMs: 1 }, () => undefined),
    ],
    ["renaming", FOLDER, rename, () => createTauriPorts().fs.rename(`${NOTE}.tmp`, NOTE)],
  ] as const)("waits for the answer of macOS: %s", async (_, path, access, run) => {
    const done = run();
    await settle();
    expect(askedAbout()).toEqual([path]);
    expect(access).not.toHaveBeenCalled();
    answer();
    await done;
    expect(access).toHaveBeenCalledOnce();
  });

  it("holds no thread with project commands", async () => {
    const { project } = createTauriPorts();
    const done = Promise.all([
      project.listFiles(FOLDER),
      project.listAssets(FOLDER),
      project.readNotes(FOLDER),
      project.search(FOLDER, "text"),
    ]);
    await settle();
    expect(otherCommands()).toEqual([]);
    answer();
    await done;
    expect(otherCommands()).toHaveLength(4);
  });
});

describe("restoring a document while macOS asks", () => {
  async function start() {
    const ports = { ...createFakePorts(), fs: createTauriPorts().fs };
    ports.storageData.set("justpaper.project", storedSession(FOLDER, NOTE));
    const content = createFakeContent();
    const doc = bindDocument(content, ports);
    await settle();
    return { ports, content, doc };
  }

  it("opens and watches it once the user allows that", async () => {
    const { content, doc } = await start();
    expect(open).not.toHaveBeenCalled();
    expect(watch).not.toHaveBeenCalled();
    answer();
    await settle();
    expect(doc.path()).toBe(NOTE);
    expect(content.getText()).toBe("stored");
    expect(vi.mocked(watch).mock.calls.map(([path]) => path)).toEqual([FOLDER, FOLDER]);
  });

  it("tells that it cannot be opened once the user refuses", async () => {
    vi.mocked(open).mockRejectedValue(REFUSED);
    const { ports, doc } = await start();
    expect(ports.dialogs.errors).toEqual([]);
    answer();
    await settle();
    expect(ports.dialogs.errors).toEqual(["„note.md“ konnte nicht geöffnet werden."]);
    expect(doc.path()).toBeNull();
  });

  it("keeps text typed meanwhile", async () => {
    const { content, doc } = await start();
    content.type("typed early");
    answer();
    await settle();
    expect(content.getText()).toBe("typed early");
    expect(doc.path()).toBeNull();
    expect(doc.isDirty()).toBe(true);
  });

  it("lets the window close", async () => {
    const { ports } = await start();
    await expect(ports.close()).resolves.toBe(true);
  });
});
