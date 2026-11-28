export type AvailableUpdate = {
  version: string;
  install: () => Promise<void>;
};

export type UpdatePorts = {
  canSelfUpdate: () => Promise<boolean>;
  check: () => Promise<AvailableUpdate | null>;
  ask: (version: string) => Promise<boolean>;
  prepareToQuit: () => Promise<boolean>;
  relaunch: () => Promise<void>;
};

/**
 * Offers an available update and, once the user agrees and unsaved work has
 * landed, installs it and relaunches. Installs before relaunch because the
 * Windows installer quits the app itself. Failures (offline, bad signature)
 * are swallowed: an update check must never disturb writing.
 */
export async function offerUpdate(ports: UpdatePorts): Promise<void> {
  try {
    if (!(await ports.canSelfUpdate())) {
      return;
    }
    const update = await ports.check();
    if (update === null || !(await ports.ask(update.version))) {
      return;
    }
    if (!(await ports.prepareToQuit())) {
      return;
    }
    await update.install();
    await ports.relaunch();
  } catch {
    return;
  }
}
