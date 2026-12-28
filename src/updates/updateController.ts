import { isBusy, type UpdateStatus } from "./updateStatus";

/** Receives download progress as a 0–1 fraction, or null while the size is unknown. */
export type DownloadProgress = (fraction: number | null) => void;

type InstallOptions = {
  /** Whether the installer itself may restart the app (Windows). */
  relaunch: boolean;
};

export type AvailableUpdate = {
  version: string;
  download: (onProgress: DownloadProgress) => Promise<void>;
  install: (options: InstallOptions) => Promise<void>;
};

export type UpdatePorts = {
  canSelfUpdate: () => Promise<boolean>;
  check: () => Promise<AvailableUpdate | null>;
  askToInstall: (version: string) => Promise<boolean>;
  prepareToQuit: () => Promise<boolean>;
  relaunch: () => Promise<void>;
  now: () => Date;
};

type UpdatePolicy = {
  autoInstall: () => boolean;
};

/** Automatic checks may open a dialog; manual ones report on the settings page only. */
type CheckTrigger = "automatic" | "manual";

export type UpdateController = {
  status: () => UpdateStatus;
  onStatusChange: (listener: (status: UpdateStatus) => void) => () => void;
  check: (trigger: CheckTrigger) => Promise<void>;
  installNow: () => Promise<void>;
  installOnQuit: () => Promise<void>;
};

/**
 * Drives the update lifecycle: check, optionally ask, download, install.
 * With auto-install the update downloads in the background and installs when
 * the app quits. Without it, automatic checks ask once per version, and nothing
 * installs without a yes. Failures
 * become a `failed` status; nothing here ever throws into the editor.
 * Installing always lands unsaved work first and runs before relaunch, because
 * the Windows installer quits the app itself.
 */
export function createUpdateController(
  ports: UpdatePorts,
  policy: UpdatePolicy,
): UpdateController {
  let status: UpdateStatus = { kind: "idle" };
  let pending: AvailableUpdate | null = null;
  let declinedVersion: string | null = null;
  let working = false;
  const listeners = new Set<(status: UpdateStatus) => void>();

  const setStatus = (next: UpdateStatus): void => {
    status = next;
    for (const listener of listeners) {
      listener(status);
    }
  };

  const fail = (error: unknown): void => {
    setStatus({ kind: "failed", message: errorMessage(error), checkedAt: ports.now() });
  };

  const download = async (update: AvailableUpdate): Promise<boolean> => {
    setStatus({ kind: "downloading", version: update.version, progress: null });
    try {
      await update.download((progress) => {
        setStatus({ kind: "downloading", version: update.version, progress });
      });
    } catch (error) {
      fail(error);
      return false;
    }
    setStatus({ kind: "ready", version: update.version });
    return true;
  };

  const install = async (update: AvailableUpdate): Promise<void> => {
    if (status.kind !== "ready" && !(await download(update))) {
      return;
    }
    if (!(await ports.prepareToQuit())) {
      return;
    }
    try {
      await update.install({ relaunch: true });
      await ports.relaunch();
    } catch (error) {
      fail(error);
    }
  };

  const offer = async (update: AvailableUpdate, trigger: CheckTrigger): Promise<void> => {
    if (policy.autoInstall()) {
      await download(update);
      return;
    }
    if (trigger === "manual" || update.version === declinedVersion) {
      return;
    }
    if (await ports.askToInstall(update.version)) {
      await install(update);
    } else {
      declinedVersion = update.version;
    }
  };

  const runCheck = async (trigger: CheckTrigger): Promise<void> => {
    if (!(await probeSelfUpdate(ports))) {
      setStatus({ kind: "unsupported" });
      return;
    }
    setStatus({ kind: "checking" });
    let update: AvailableUpdate | null;
    try {
      update = await ports.check();
    } catch (error) {
      fail(error);
      return;
    }
    if (update === null) {
      setStatus({ kind: "upToDate", checkedAt: ports.now() });
      return;
    }
    pending = update;
    setStatus({ kind: "available", version: update.version });
    await offer(update, trigger);
  };

  const exclusive = async (task: () => Promise<void>): Promise<void> => {
    if (working || isBusy(status)) {
      return;
    }
    working = true;
    try {
      await task();
    } finally {
      working = false;
    }
  };

  return {
    status: () => status,
    onStatusChange: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    check: (trigger) =>
      exclusive(async () => {
        if (status.kind !== "ready") {
          await runCheck(trigger);
        }
      }),
    installNow: () =>
      exclusive(async () => {
        if (pending !== null) {
          await install(pending);
        }
      }),
    installOnQuit: async () => {
      if (pending === null || status.kind !== "ready" || !policy.autoInstall()) {
        return;
      }
      await pending.install({ relaunch: false }).catch(() => undefined);
    },
  };
}

/**
 * Resolves to whether this install updates itself; a failing probe (no IPC,
 * plain browser) counts as no.
 */
async function probeSelfUpdate(ports: UpdatePorts): Promise<boolean> {
  try {
    return await ports.canSelfUpdate();
  } catch {
    return false;
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
