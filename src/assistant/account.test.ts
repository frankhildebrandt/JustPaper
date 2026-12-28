import { expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, type AppSettings, type AssistantMode } from "../settings";
import { bindAccount } from "./account";
import type { AccountState } from "./assistantPort";

function setup(mode: AssistantMode) {
  let settings: AppSettings = { ...DEFAULT_SETTINGS, assistant: mode };
  let changed: (next: AppSettings) => void = () => undefined;
  const states: Record<string, AccountState> = { subscription: "signedIn", api: "signedOut" };
  const port = {
    account: vi.fn(async (access: string) => states[access]),
    signIn: vi.fn(async (access: string) => {
      states[access] = "signedIn";
    }),
    signOut: vi.fn(async () => undefined),
    cancel: vi.fn(),
  };
  const account = bindAccount(port, {
    get: () => settings,
    onChange: (listener) => {
      changed = listener;
      return () => undefined;
    },
  });
  const choose = (assistant: AssistantMode): void => {
    settings = { ...settings, assistant };
    changed(settings);
  };
  return { account, port, choose };
}

it("keeps the plan and the API key apart", async () => {
  const { account, choose, port } = setup("off");
  await account.refresh();
  expect(port.account).not.toHaveBeenCalled();
  choose("subscription");
  await vi.waitFor(() => expect(account.status()).toBe("signedIn"));
  choose("api");
  await vi.waitFor(() => expect(account.status()).toBe("signedOut"));
  await account.signIn("key");
  expect(port.signIn).toHaveBeenCalledWith("api", "key");
  expect(account.status()).toBe("signedIn");
});

it("reports a failed sign-in but not a cancelled one", async () => {
  const { account, port } = setup("api");
  port.signIn.mockRejectedValueOnce({ kind: "other", message: "Kein Netz" });
  await account.signIn("key");
  expect(account.problem()).toBe("Kein Netz");
  port.signIn.mockRejectedValueOnce({ kind: "cancelled" });
  await account.signIn("key");
  expect(account.problem()).toBeUndefined();
  expect(account.status()).toBe("signedOut");
});

it("ignores an old answer after a switch to the API and back", async () => {
  const { account, choose, port } = setup("off");
  let answerFirst: (state: AccountState) => void = () => undefined;
  port.account.mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)));
  choose("subscription");
  choose("api");
  choose("subscription");
  await vi.waitFor(() => expect(account.status()).toBe("signedIn"));
  answerFirst("signedOut");
  await Promise.resolve();
  expect(account.status()).toBe("signedIn");
});

it("keeps showing a sign-in that began while the account was still being checked", async () => {
  const { account, port } = setup("api");
  let answerFirst: (state: AccountState) => void = () => undefined;
  port.account.mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)));
  port.signIn.mockReturnValueOnce(new Promise(() => undefined));
  const checking = account.refresh();
  void account.signIn("key");
  answerFirst("signedOut");
  await checking;
  expect(account.status()).toBe("signingIn");
});
