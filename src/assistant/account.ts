import type { SettingsBinding } from "../settings";
import { asFailure, failureText, type Access, type AccountState, type AssistantPort } from "./assistantPort";

export type AccountStatus = AccountState | "unknown" | "signingIn";

export type AssistantAccount = {
  status: () => AccountStatus;
  /** What went wrong last, worded for the user. */
  problem: () => string | undefined;
  refresh: () => Promise<void>;
  signIn: (key?: string) => Promise<void>;
  cancelSignIn: () => void;
  signOut: () => Promise<void>;
  onChange: (listener: () => void) => void;
};

/**
 * Follows whether Codex is ready for the access chosen in the settings. An
 * answer for an access that is no longer chosen is ignored.
 */
export function bindAccount(
  port: Pick<AssistantPort, "account" | "signIn" | "signOut" | "cancel">,
  settings: Pick<SettingsBinding, "get" | "onChange">,
): AssistantAccount {
  let access = settings.get().assistant;
  let status: AccountStatus = "unknown";
  let problem: string | undefined;
  const listeners = new Set<() => void>();

  const set = (next: AccountStatus, nextProblem?: string): void => {
    status = next;
    problem = nextProblem;
    for (const listener of listeners) {
      listener();
    }
  };

  const load = async (afterProblem?: string): Promise<void> => {
    const asked = access;
    if (asked === "off") {
      set("unknown");
      return;
    }
    try {
      const state = await port.account(asked);
      if (asked === access) set(state, afterProblem);
    } catch (error) {
      if (asked === access) set("unknown", failureText(error));
    }
  };

  const change = async (work: (chosen: Access) => Promise<void>): Promise<void> => {
    if (access === "off") {
      return;
    }
    try {
      await work(access);
      await load();
    } catch (error) {
      await load(asFailure(error).kind === "cancelled" ? undefined : failureText(error));
    }
  };

  settings.onChange((next) => {
    if (next.assistant !== access) {
      access = next.assistant;
      status = "unknown";
      void load();
    }
  });

  return {
    status: () => status,
    problem: () => problem,
    refresh: async () => {
      if (status !== "signingIn") await load();
    },
    signIn: async (key) => {
      set("signingIn");
      await change((chosen) => port.signIn(chosen, key));
    },
    cancelSignIn: port.cancel,
    signOut: () => change(port.signOut),
    onChange: (listener) => {
      listeners.add(listener);
    },
  };
}
