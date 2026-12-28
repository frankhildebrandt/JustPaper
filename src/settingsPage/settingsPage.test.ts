// @vitest-environment happy-dom
import { expect, it } from "vitest";
import type { AssistantAccount } from "../assistant/account";
import { DEFAULT_SETTINGS, type SettingsBinding } from "../settings";
import type { UpdateController } from "../updates/updateController";
import type { UpdateStatus } from "../updates/updateStatus";
import { installSettingsPage } from ".";
import { ASSISTANT_SECTION } from "./assistantSection";
import { UPDATES_SECTION } from "./updatesSection";

it("shows update progress without emptying the API key that is being typed", () => {
  const root = document.createElement("div");
  let status: UpdateStatus = { kind: "idle" };
  let report = (_status: UpdateStatus): void => undefined;
  const page = installSettingsPage({
    root,
    background: [],
    settings: {
      get: () => ({ ...DEFAULT_SETTINGS, assistant: "api" }),
      onChange: () => () => undefined,
    } as unknown as SettingsBinding,
    updates: {
      status: () => status,
      onStatusChange: (listener: typeof report) => {
        report = listener;
      },
    } as unknown as UpdateController,
    account: {
      status: () => "signedOut",
      problem: () => undefined,
      onChange: () => undefined,
    } as unknown as AssistantAccount,
    openStyle: () => undefined,
    onClose: () => undefined,
  });
  const download = (progress: number): void => {
    status = { kind: "downloading", version: "0.4.0", progress };
    report(status);
  };

  page.open(ASSISTANT_SECTION);
  const key = (): HTMLInputElement => root.querySelector<HTMLInputElement>('[data-focus="assistant-key"]')!;
  key().value = "sk-half";
  download(0.1);
  expect(key().value).toBe("sk-half");

  page.open(UPDATES_SECTION);
  download(0.2);
  expect(root.textContent).toContain("20 %");
  page.close();
});
