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
 * Follows whether Codex is ready for the access chosen in the settings. Only
 * the answer to the latest question counts, and none once a sign-in started or
 * the AI was turned off.
 */
export function bindAccount(
  port: Pick<AssistantPort, "account" | "signIn" | "signOut" | "cancel">,
  settings: Pick<SettingsBinding, "get" | "onChange">,
): AssistantAccount {
  let access = settings.get().assistant;
  let status: AccountStatus = "unknown";
  let problem: string | undefined;
  let latest: Promise<AccountState> | undefined;
  const listeners = new Set<() => void>();

  const set = (next: AccountStatus, nextProblem?: string): void => {
    status = next;
    problem = nextProblem;
    for (const listener of listeners) {
      listener();
    }
  };

  const load = async (afterProblem?: string): Promise<void> => {
    if (access === "off") {
      latest = undefined;
      set("unknown");
      return;
    }
    const asked = port.account(access);
    latest = asked;
    try {
      const state = await asked;
      if (latest === asked) set(state, afterProblem);
    } catch (error) {
      if (latest === asked) set("unknown", failureText(error));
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
      latest = undefined;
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
