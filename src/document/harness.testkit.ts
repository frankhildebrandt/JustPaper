import { vi } from "vitest";
import {
  createFakeContent,
  createFakePorts,
  type FakeContent,
  type FakePorts,
} from "./fakePorts.testkit";
import { bindDocument } from "./index";
import type { DocumentBinding } from "./types";

export const AUTOSAVE_MS = 800;

export type Harness = { ports: FakePorts; content: FakeContent; doc: DocumentBinding };

/** The stored window state as `bindDocument` finds it at startup. */
export function storedSession(root: string | null, lastFile: string | null): string {
  return JSON.stringify({ root, lastFile, carets: {}, typstMain: null });
}

/** Lets everything run that waits for no timer. */
export async function settle(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
}

/** Binds a document to fake ports that hold `files`. */
export async function harness(
  files: Record<string, string>,
  project?: { root: string; lastFile?: string },
): Promise<Harness> {
  const ports = createFakePorts(files);
  if (project) {
    ports.storageData.set(
      "justpaper.project",
      storedSession(project.root, project.lastFile ?? null),
    );
  }
  const content = createFakeContent();
  const doc = bindDocument(content, ports);
  await settle();
  return { ports, content, doc };
}

/** Binds the document of another window that shares the files and the lock of `first`. */
export async function anotherWindow(first: Harness): Promise<Harness> {
  const ports = { ...createFakePorts(), fs: first.ports.fs, fileLock: first.ports.fileLock };
  const content = createFakeContent();
  const doc = bindDocument(content, ports);
  await settle();
  return { ports, content, doc };
}

/** Opens `path` as if picked in the file dialog. */
export async function openFile(h: Harness, path: string): Promise<void> {
  h.ports.dialogs.nextPick = path;
  await h.doc.open();
}
