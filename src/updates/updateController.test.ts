import { describe, expect, it, vi } from "vitest";
import type { AvailableUpdate, UpdatePorts } from "./updateController";
import { createUpdateController } from "./updateController";
import type { UpdateStatus } from "./updateStatus";

const NOW = new Date(2026, 10, 28, 14, 3);

type Harness = UpdatePorts & { log: string[] };

function fakeUpdate(log: string[], overrides: Partial<AvailableUpdate> = {}): AvailableUpdate {
  return {
    version: "0.4.0",
    download: async (onProgress) => {
      onProgress(null);
      onProgress(0.5);
      log.push("download");
    },
    install: async ({ relaunch }) => {
      log.push(relaunch ? "install" : "install on quit");
    },
    ...overrides,
  };
}

function ports(overrides: Partial<UpdatePorts> = {}): Harness {
  const log: string[] = [];
  return {
    log,
    canSelfUpdate: async () => true,
    check: async () => fakeUpdate(log),
    askToInstall: async (version) => {
      log.push(`ask ${version}`);
      return true;
    },
    prepareToQuit: async () => {
      log.push("prepare");
      return true;
    },
    relaunch: async () => {
      log.push("relaunch");
    },
    now: () => NOW,
    ...overrides,
  };
}

function controller(p: UpdatePorts, autoInstall = false) {
  return createUpdateController(p, { autoInstall: () => autoInstall });
}

describe("automatic checks without auto-install", () => {
  it("asks, downloads, installs, and relaunches, landing unsaved work before each of the last two", async () => {
    const p = ports();
    await controller(p).check("automatic");
    expect(p.log).toEqual(["ask 0.4.0", "download", "prepare", "install", "prepare", "relaunch"]);
  });

  it("does not ask again for a version the user postponed", async () => {
    const p = ports({
      askToInstall: async (version) => {
        p.log.push(`ask ${version}`);
        return false;
      },
    });
    const updates = controller(p);
    await updates.check("automatic");
    await updates.check("automatic");
    expect(p.log).toEqual(["ask 0.4.0"]);
    expect(updates.status()).toEqual({ kind: "available", version: "0.4.0" });
  });

  it("does not install when the user cancels the unsaved-changes question", async () => {
    const p = ports({ prepareToQuit: async () => false });
    const updates = controller(p);
    await updates.check("automatic");
    expect(p.log).toEqual(["ask 0.4.0", "download"]);
    expect(updates.status()).toEqual({ kind: "ready", version: "0.4.0" });
  });
});

describe("manual checks", () => {
  it("reports an available update without a dialog", async () => {
    const p = ports();
    const updates = controller(p);
    await updates.check("manual");
    expect(p.log).toEqual([]);
    expect(updates.status()).toEqual({ kind: "available", version: "0.4.0" });
  });
});

describe("auto-install", () => {
  it("downloads in the background and installs only when quitting", async () => {
    const p = ports();
    const updates = controller(p, true);
    await updates.check("automatic");
    expect(p.log).toEqual(["download"]);
    expect(updates.status()).toEqual({ kind: "ready", version: "0.4.0" });

    await updates.installOnQuit();
    expect(p.log).toEqual(["download", "install on quit"]);
  });

  it("stops checking once an update waits for installation", async () => {
    let checks = 0;
    const p = ports({
      check: async () => {
        checks += 1;
        return fakeUpdate(p.log);
      },
    });
    const updates = controller(p, true);
    await updates.check("automatic");
    await updates.check("automatic");
    expect(checks).toBe(1);
  });

  it("reports download progress", async () => {
    const seen: UpdateStatus[] = [];
    const updates = controller(ports(), true);
    updates.onStatusChange((status) => seen.push(status));
    await updates.check("automatic");
    expect(seen.filter((status) => status.kind === "downloading")).toEqual([
      { kind: "downloading", version: "0.4.0", progress: null },
      { kind: "downloading", version: "0.4.0", progress: null },
      { kind: "downloading", version: "0.4.0", progress: 0.5 },
    ]);
  });
});

describe("installNow", () => {
  it("installs a downloaded update without downloading again", async () => {
    const p = ports();
    const updates = controller(p, true);
    await updates.check("automatic");
    await updates.installNow();
    expect(p.log).toEqual(["download", "prepare", "install", "prepare", "relaunch"]);
  });
});

describe("an installed update", () => {
  /** Says yes to installing and no to the restart that follows. */
  function stayingOpen() {
    const answers = [true, false];
    const p = ports({ prepareToQuit: async () => answers.shift() ?? true });
    return { p, updates: controller(p) };
  }

  it("stays open for text typed while installing and restarts later without installing again", async () => {
    const { p, updates } = stayingOpen();
    await updates.check("automatic");
    expect(updates.status()).toEqual({ kind: "installed", version: "0.4.0" });
    expect(p.log).toEqual(["ask 0.4.0", "download", "install"]);
    await updates.installNow();
    expect(p.log).toEqual(["ask 0.4.0", "download", "install", "relaunch"]);
  });

  it("is neither looked for nor installed again", async () => {
    const { p, updates } = stayingOpen();
    await updates.check("automatic");
    await updates.check("manual");
    await updates.installOnQuit();
    expect(p.log).toEqual(["ask 0.4.0", "download", "install"]);
    expect(updates.status().kind).toBe("installed");
  });

  it("is not installed twice when quitting is called off", async () => {
    const p = ports();
    const updates = controller(p, true);
    await updates.check("automatic");
    await updates.installOnQuit();
    await updates.installOnQuit();
    expect(p.log).toEqual(["download", "install on quit"]);
    expect(updates.status()).toEqual({ kind: "installed", version: "0.4.0" });
  });

  it.each([true, false])("is waited for, not installed twice, when the app quits meanwhile (auto-install: %s)", async (auto) => {
    let finish = (): void => undefined;
    const p = ports({
      check: async () =>
        fakeUpdate(p.log, {
          install: () => {
            p.log.push("install");
            return new Promise((resolve) => (finish = resolve));
          },
        }),
      prepareToQuit: async () => true,
    });
    const updates = controller(p, auto);
    await updates.check("manual");
    const installing = updates.installNow();
    await vi.waitFor(() => expect(p.log).toContain("install"));
    const quitting = updates.installOnQuit().then(() => p.log.push("quit"));
    await Promise.resolve();
    await Promise.resolve();
    expect(p.log).toEqual(["download", "install"]);
    finish();
    await Promise.all([installing, quitting]);
    expect(p.log.filter((entry) => entry === "install")).toHaveLength(1);
    expect(updates.status().kind).toBe("installed");
  });

  it("stays installed when the restart fails", async () => {
    const p = ports({ relaunch: async () => Promise.reject("denied") });
    const updates = controller(p);
    await updates.check("automatic");
    expect(updates.status().kind).toBe("installed");
  });
});

describe("installOnQuit", () => {
  it("leaves a downloaded update alone while automatic installation is off", async () => {
    const p = ports({ prepareToQuit: async () => false });
    const updates = controller(p);
    await updates.check("automatic");
    expect(updates.status().kind).toBe("ready");
    await updates.installOnQuit();
    expect(p.log).toEqual(["ask 0.4.0", "download"]);
  });

  it("does nothing while an update is only available, not downloaded", async () => {
    const p = ports();
    const updates = controller(p);
    await updates.check("manual");
    await updates.installOnQuit();
    expect(p.log).toEqual([]);
  });

  it("never blocks quitting when installation fails", async () => {
    const p = ports({
      check: async () =>
        fakeUpdate(p.log, {
          install: async () => {
            throw new Error("disk full");
          },
        }),
    });
    const updates = controller(p, true);
    await updates.check("automatic");
    await expect(updates.installOnQuit()).resolves.toBeUndefined();
  });
});

describe("unsupported installs and failures", () => {
  it("never checks on installs that cannot update themselves", async () => {
    let checked = false;
    const updates = controller(
      ports({
        canSelfUpdate: async () => false,
        check: async () => {
          checked = true;
          return null;
        },
      }),
    );
    await updates.check("manual");
    expect(checked).toBe(false);
    expect(updates.status()).toEqual({ kind: "unsupported" });
  });

  it("treats a failing capability probe as unsupported", async () => {
    const updates = controller(
      ports({
        canSelfUpdate: async () => {
          throw new Error("no ipc");
        },
      }),
    );
    await updates.check("manual");
    expect(updates.status()).toEqual({ kind: "unsupported" });
  });

  it("reports network failures instead of throwing", async () => {
    const updates = controller(
      ports({
        check: async () => {
          throw "offline";
        },
      }),
    );
    await expect(updates.check("automatic")).resolves.toBeUndefined();
    expect(updates.status()).toEqual({ kind: "failed", message: "offline", checkedAt: NOW });
  });

  it("reports download failures", async () => {
    const p = ports({
      check: async () =>
        fakeUpdate(p.log, {
          download: async () => {
            throw new Error("signature mismatch");
          },
        }),
    });
    const updates = controller(p, true);
    await updates.check("automatic");
    expect(updates.status()).toEqual({
      kind: "failed",
      message: "signature mismatch",
      checkedAt: NOW,
    });
  });

  it("ignores a check while another one is running", async () => {
    let release: (value: null) => void = () => undefined;
    let checks = 0;
    const updates = controller(
      ports({
        check: () => {
          checks += 1;
          return new Promise((resolve) => {
            release = resolve;
          });
        },
      }),
    );
    const first = updates.check("manual");
    await Promise.resolve();
    await updates.check("manual");
    release(null);
    await first;
    expect(checks).toBe(1);
  });
});
