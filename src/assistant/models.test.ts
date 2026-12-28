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
  const update = vi.fn((patch: Partial<AppSettings>) => void (settings = { ...settings, ...patch }));
  const onChange = vi.fn();
  const catalog = bindModels(port, { get: () => settings, update }, { status: () => status }, onChange);
  return { catalog, port, update, onChange, settings: () => settings, setStatus: (next: AccountStatus) => (status = next) };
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
