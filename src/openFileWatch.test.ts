import { describe, expect, it, vi } from "vitest";
import type { WatchEventKind } from "./document/ports";
import { bindOpenFileWatch } from "./openFileWatch";

type Emit = (paths: string[], kind: WatchEventKind) => void;

describe("bindOpenFileWatch", () => {
  it("passes on what is reported while the file is open", async () => {
    const onReport = vi.fn();
    let emit: Emit | undefined;
    const watch = bindOpenFileWatch(async (_path, onEvent) => {
      emit = onEvent;
      return () => {};
    }, onReport);

    watch.follow("/vault/notes.md");
    await Promise.resolve();
    emit?.(["/vault/notes.md", "/vault/other.md"], "renamed");

    expect(onReport.mock.calls).toEqual([
      ["/vault/notes.md", ["/vault/notes.md", "/vault/other.md"], "renamed"],
    ]);
  });

  it("stops notifying after disconnect", async () => {
    const onFileChanged = vi.fn();
    let emit: Emit | undefined;
    const watch = bindOpenFileWatch(async (_path, onEvent) => {
      emit = onEvent;
      return () => {};
    }, onFileChanged);

    watch.follow("/vault/notes.md");
    await Promise.resolve();
    watch.disconnect();
    emit?.(["/vault/notes.md"], "changed");

    expect(onFileChanged).not.toHaveBeenCalled();
  });

  it("drops a watch that resolves after a newer follow", async () => {
    const onFileChanged = vi.fn();
    const unwatchOld = vi.fn();
    let emitOld: Emit | undefined;
    let resolveOld: ((unwatch: () => void) => void) | undefined;
    const watch = bindOpenFileWatch((path, onEvent) => {
      if (path === "/vault/old.md") {
        emitOld = onEvent;
        return new Promise((resolve) => {
          resolveOld = resolve;
        });
      }
      return Promise.resolve(() => {});
    }, onFileChanged);

    watch.follow("/vault/old.md");
    watch.follow("/vault/new.md");
    resolveOld?.(unwatchOld);
    await Promise.resolve();
    emitOld?.(["/vault/old.md"], "changed");

    expect(unwatchOld).toHaveBeenCalledTimes(1);
    expect(onFileChanged).not.toHaveBeenCalled();
  });
});
