// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";
import type { AccountStatus, AssistantAccount } from "../assistant/account";
import type { AssistantPort, Model } from "../assistant/assistantPort";
import { DEFAULT_SETTINGS, type SettingsBinding } from "../settings";
import type { UpdateController } from "../updates/updateController";
import type { UpdateStatus } from "../updates/updateStatus";
import { installSettingsPage } from ".";
import { ASSISTANT_SECTION } from "./assistantSection";
import { UPDATES_SECTION } from "./updatesSection";

function install(accountStatus: AccountStatus) {
  const root = document.createElement("div");
  const readInstruction = vi.fn(async (_title: string) => "");
  const openStyle = vi.fn(async () => undefined);
  let focus = (): void => undefined;
  const models = vi.fn(async (): Promise<Model[]> => []);
  let accountChanged = (): void => undefined;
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
      status: () => accountStatus,
      problem: () => undefined,
      onChange: (listener: () => void) => {
        accountChanged = listener;
      },
    } as unknown as AssistantAccount,
    port: { models, readInstruction, openStyle } as unknown as AssistantPort,
    onFocus: (listener) => {
      focus = listener;
    },
    onClose: () => undefined,
  });
  const download = (progress: number): void => {
    status = { kind: "downloading", version: "0.4.0", progress };
    report(status);
  };

  return { root, page, models, readInstruction, openStyle, focus: () => focus(), download, accountChanged: () => accountChanged() };
}

it("redraws without emptying the API key that is being typed", () => {
  const { root, page, download, accountChanged } = install("signedOut");
  page.open(ASSISTANT_SECTION);
  const key = (): HTMLInputElement => root.querySelector<HTMLInputElement>('[data-focus="assistant-key"]')!;
  key().value = "sk-half";
  download(0.1);
  expect(key().value).toBe("sk-half");
  const before = key();
  accountChanged();
  expect(key()).not.toBe(before);
  expect(key().value).toBe("sk-half");

  page.open(UPDATES_SECTION);
  download(0.2);
  expect(root.textContent).toContain("20 %");
  page.close();
});

it("asks Codex for its models only while the AI section is shown", () => {
  const { page, models, accountChanged } = install("signedIn");
  accountChanged();
  page.open(UPDATES_SECTION);
  accountChanged();
  expect(models).not.toHaveBeenCalled();
  page.open(ASSISTANT_SECTION);
  expect(models).toHaveBeenCalledOnce();
  page.close();
});

it("sees an instruction that was changed in another window", async () => {
  const { root, page, readInstruction, focus } = install("signedOut");
  page.open(ASSISTANT_SECTION);
  root.querySelector<HTMLInputElement>(".settings-secret")!.value = "sk-half";
  readInstruction.mockResolvedValue("Nur knapper.");
  focus();
  await vi.waitFor(() => expect(root.textContent).toContain("Eigene Fassung"));
  expect(root.querySelector<HTMLInputElement>(".settings-secret")!.value).toBe("sk-half");
  page.close();
  readInstruction.mockClear();
  focus();
  expect(readInstruction).not.toHaveBeenCalled();
});

it("says that the style profile cannot be opened until it works again", async () => {
  const { root, page, openStyle } = install("signedOut");
  const open = (): void => root.querySelector<HTMLButtonElement>('[data-focus="assistant-style"]')!.click();
  const problem = "Dein Stilprofil lässt sich nicht öffnen.";
  page.open(ASSISTANT_SECTION);
  openStyle.mockRejectedValueOnce("Permission denied (os error 13)");
  open();
  await vi.waitFor(() => expect(root.textContent).toContain(problem));
  open();
  await vi.waitFor(() => expect(root.textContent).not.toContain(problem));
  page.close();
});
