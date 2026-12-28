// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import type { AccountStatus, AssistantAccount } from "../assistant/account";
import { DEFAULT_SETTINGS, type AssistantMode } from "../settings";
import { assistantSection } from "./assistantSection";
import { renderSettings } from "./renderSettings";

afterEach(() => void vi.restoreAllMocks());

function render(assistant: AssistantMode, status: AccountStatus, problem?: string) {
  const root = document.createElement("div");
  const signIn = vi.fn(async () => undefined);
  const account = { status: () => status, problem: () => problem, signIn } as unknown as AssistantAccount;
  const settings = { get: () => ({ ...DEFAULT_SETTINGS, assistant }), update: vi.fn() };
  const section = assistantSection({ settings, account, openStyle: () => undefined });
  renderSettings(root, [section], { activeId: section.id, navigate: () => undefined, close: () => undefined });
  return { root, signIn };
}

it("takes an API key once and never shows it", () => {
  const { root, signIn } = render("api", "signedOut");
  const input = root.querySelector<HTMLInputElement>('[data-focus="assistant-key"]')!;
  const submit = (): boolean => root.querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
  submit();
  expect(signIn).not.toHaveBeenCalled();
  input.value = " sk-key ";
  submit();
  expect(signIn).toHaveBeenCalledWith("sk-key");
  expect(input.type).toBe("password");
});

it("signs in to ChatGPT in the browser and shows what went wrong", () => {
  const { root, signIn } = render("subscription", "signedOut", "Kein Netz");
  expect(root.textContent).toContain("Kein Netz");
  root.querySelector<HTMLButtonElement>('[data-focus="assistant-account"]')!.click();
  expect(signIn).toHaveBeenCalledWith();
});

it("asks for no account while the AI is off", () => {
  expect(render("off", "unknown").root.querySelector('[data-focus="assistant-account"]')).toBeNull();
});

it.each([
  ["Macintosh; Intel Mac OS X", true],
  ["Windows NT 10.0", false],
  ["X11; Linux x86_64", false],
])("names Homebrew only on a Mac (%s)", (userAgent, isNamed) => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);
  const { textContent } = render("api", "missing").root;
  expect(textContent).toContain("Codex fehlt noch");
  expect(textContent?.includes("brew")).toBe(isNamed);
});
