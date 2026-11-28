import { describe, expect, it } from "vitest";
import { offerUpdate, type UpdatePorts } from "./offerUpdate";

function ports(overrides: Partial<UpdatePorts> = {}): UpdatePorts & { log: string[] } {
  const log: string[] = [];
  return {
    log,
    canSelfUpdate: async () => true,
    check: async () => ({
      version: "0.4.0",
      install: async () => {
        log.push("install");
      },
    }),
    ask: async (version) => {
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
    ...overrides,
  };
}

describe("offerUpdate", () => {
  it("asks, lands unsaved work, installs, and relaunches in that order", async () => {
    const p = ports();
    await offerUpdate(p);
    expect(p.log).toEqual(["ask 0.4.0", "prepare", "install", "relaunch"]);
  });

  it("does nothing on installs that cannot update themselves", async () => {
    const p = ports({ canSelfUpdate: async () => false });
    await offerUpdate(p);
    expect(p.log).toEqual([]);
  });

  it("does nothing without an available update", async () => {
    const p = ports({ check: async () => null });
    await offerUpdate(p);
    expect(p.log).toEqual([]);
  });

  it("does not install when the user postpones", async () => {
    const p = ports({ ask: async () => false });
    await offerUpdate(p);
    expect(p.log).toEqual([]);
  });

  it("does not install when the user cancels the unsaved-changes question", async () => {
    const p = ports({ prepareToQuit: async () => false });
    await offerUpdate(p);
    expect(p.log).toEqual(["ask 0.4.0"]);
  });

  it("swallows network and install failures so startup never breaks", async () => {
    const p = ports({
      check: async () => {
        throw new Error("offline");
      },
    });
    await expect(offerUpdate(p)).resolves.toBeUndefined();
  });
});
