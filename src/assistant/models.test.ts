import { expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, type AppSettings } from "../settings";
import type { AccountStatus } from "./account";
import type { Model } from "./assistantPort";
import { bindModels } from "./models";

const BIG: Model = { name: "gpt-big", title: "GPT Big", efforts: ["low", "max"] };

function setup(saved: Partial<AppSettings>, answer: () => Promise<Model[]>) {
  let settings: AppSettings = { ...DEFAULT_SETTINGS, assistant: "subscription", ...saved };
  let status: AccountStatus = "signedIn";
  const port = { models: vi.fn(answer) };
  const settingsListeners: ((next: AppSettings) => void)[] = [];
  const accountListeners: (() => void)[] = [];
  const update = vi.fn((patch: Partial<AppSettings>) => {
    settings = { ...settings, ...patch };
    settingsListeners.forEach((listener) => listener(settings));
  });
  const binding = {
    get: () => settings,
    update,
    onChange: (listener: (next: AppSettings) => void) => {
      settingsListeners.push(listener);
      return () => undefined;
    },
  };
  const account = { status: () => status, onChange: (listener: () => void) => void accountListeners.push(listener) };
  const setStatus = (next: AccountStatus): void => {
    status = next;
    accountListeners.forEach((listener) => listener());
  };
  const onChange = vi.fn();
  const catalog = bindModels(port, binding, account, onChange);
  return { catalog, port, update, onChange, settings: () => settings, setStatus };
}

/** Answers each request for models only when the test says so. */
function answers() {
  const pending: ((models: Model[]) => void)[] = [];
  return { pending, answer: () => new Promise<Model[]>((resolve) => void pending.push(resolve)) };
}

it("keeps a choice that Codex still offers", async () => {
  const { catalog, update, onChange } = setup({ assistantModel: "gpt-big", assistantEffort: "max" }, async () => [BIG]);
  await catalog.load();
  expect(catalog.models()).toEqual([BIG]);
  expect(update).not.toHaveBeenCalled();
  expect(onChange).toHaveBeenCalledOnce();
});

it.each([
  [{ assistantModel: "gpt-gone", assistantEffort: "max" }, { assistantModel: "", assistantEffort: "" }],
  [{ assistantModel: "gpt-gone", assistantEffort: "high" }, { assistantModel: "", assistantEffort: "high" }],
  [{ assistantModel: "gpt-big", assistantEffort: "high" }, { assistantModel: "gpt-big", assistantEffort: "" }],
] as const)("makes automatic what is gone from %o", async (saved, expected) => {
  const { catalog, settings } = setup(saved, async () => [BIG]);
  await catalog.load();
  expect(settings()).toMatchObject(expected);
});

it("leaves the choice alone when Codex cannot tell", async () => {
  const { catalog, settings, onChange } = setup({ assistantModel: "gpt-big" }, () => Promise.reject({ kind: "other" }));
  expect(catalog.failed()).toBe(false);
  await catalog.load();
  expect(catalog.failed()).toBe(true);
  expect(catalog.models()).toBeUndefined();
  expect(settings().assistantModel).toBe("gpt-big");
  expect(onChange).toHaveBeenCalledOnce();
});

it("asks only while signed in and forgets the models of another access", async () => {
  const { catalog, port, update, setStatus } = setup({}, async () => [BIG]);
  setStatus("signedOut");
  await catalog.load();
  expect(port.models).not.toHaveBeenCalled();
  setStatus("signedIn");
  const loading = catalog.load();
  update({ assistant: "api" });
  await loading;
  expect(catalog.models()).toBeUndefined();
  await catalog.load();
  expect(port.models).toHaveBeenLastCalledWith("api");
  expect(catalog.models()).toEqual([BIG]);
});

it("ignores a late answer from before the access changed", async () => {
  const { pending, answer } = answers();
  const { catalog, update, settings } = setup({}, answer);
  const first = catalog.load();
  update({ assistant: "api" });
  update({ assistant: "subscription" });
  const second = catalog.load();
  pending[1]([BIG]);
  await second;
  update({ assistantModel: "gpt-big" });
  pending[0]([]);
  await first;
  expect(settings().assistantModel).toBe("gpt-big");
  expect(catalog.models()).toEqual([BIG]);
});

it("asks again for a new key while the request for the old one still runs", async () => {
  const { pending, answer } = answers();
  const { catalog, setStatus } = setup({ assistant: "api" }, answer);
  const first = catalog.load();
  setStatus("signedOut");
  setStatus("signingIn");
  setStatus("signedIn");
  const second = catalog.load();
  expect(pending).toHaveLength(2);
  pending[1]([BIG]);
  await second;
  pending[0]([]);
  await first;
  expect(catalog.models()).toEqual([BIG]);
});

it("forgets the models of an account that signs out", async () => {
  const { catalog, setStatus } = setup({}, async () => [BIG]);
  await catalog.load();
  setStatus("signedIn");
  expect(catalog.models()).toEqual([BIG]);
  setStatus("signedOut");
  expect(catalog.models()).toBeUndefined();
});
