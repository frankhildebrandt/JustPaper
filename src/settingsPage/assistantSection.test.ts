// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import type { AccountStatus, AssistantAccount } from "../assistant/account";
import type { Model } from "../assistant/assistantPort";
import { INSTRUCTIONS, type InstructionName } from "../assistant/instructions";
import { DEFAULT_SETTINGS, type AppSettings, type AssistantMode } from "../settings";
import { assistantSection } from "./assistantSection";
import { renderSettings } from "./renderSettings";

afterEach(() => void vi.restoreAllMocks());

type Extras = { problem?: string; models?: Model[]; failed?: boolean; own?: InstructionName; instructionProblem?: string; saved?: Partial<AppSettings> };

function render(assistant: AssistantMode, status: AccountStatus, { problem, models, failed = false, own, instructionProblem, saved }: Extras = {}) {
  const root = document.createElement("div");
  const signIn = vi.fn(async () => undefined);
  const account = { status: () => status, problem: () => problem, signIn } as unknown as AssistantAccount;
  const settings = { get: () => ({ ...DEFAULT_SETTINGS, ...saved, assistant }), update: vi.fn() };
  const catalog = { models: () => models, failed: () => failed };
  const instructions = {
    isOwn: (name: InstructionName) => name === own,
    problem: () => instructionProblem,
    open: vi.fn(async () => undefined),
    reset: vi.fn(async () => undefined),
  };
  const section = assistantSection({ settings, account, catalog, instructions, openStyle: () => undefined });
  renderSettings(root, [section], { activeId: section.id, navigate: () => undefined, close: () => undefined });
  const select = (id: string): HTMLSelectElement => root.querySelector<HTMLSelectElement>(`select[data-focus="${id}"]`)!;
  const texts = (id: string): (string | null)[] => [...select(id).options].map(({ text }) => text);
  const pick = (id: string, value: string): void => {
    select(id).value = value;
    select(id).dispatchEvent(new Event("change"));
  };
  return { root, signIn, select, texts, pick, instructions, update: settings.update };
}

const MODELS: Model[] = [
  { name: "gpt-big", title: "GPT Big", efforts: ["low", "high", "max"] },
  { name: "gpt-small", title: "GPT Small", efforts: ["low"] },
];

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
  const { root, signIn } = render("subscription", "signedOut", { problem: "Kein Netz" });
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

it("offers the models of Codex and the efforts they know", () => {
  const { select, texts, pick, update } = render("subscription", "signedIn", {
    models: MODELS,
    saved: { assistantModel: "gpt-big", assistantEffort: "max" },
  });
  expect(texts("assistant-model")).toEqual(["Automatisch", "GPT Big", "GPT Small"]);
  expect(select("assistant-model").value).toBe("gpt-big");
  expect(texts("assistant-effort")).toEqual(["Automatisch", "Niedrig", "Hoch", "Maximal"]);
  pick("assistant-model", "gpt-small");
  expect(update).toHaveBeenLastCalledWith({ assistantModel: "gpt-small", assistantEffort: "" });
  pick("assistant-effort", "low");
  expect(update).toHaveBeenLastCalledWith({ assistantEffort: "low" });
});

it("stays automatic when Codex names no models", () => {
  const { root, select, texts } = render("api", "signedIn", { failed: true });
  expect(texts("assistant-model")).toEqual(["Automatisch"]);
  expect(select("assistant-model").value).toBe("");
  expect(texts("assistant-effort")).toEqual(["Automatisch", "Niedrig", "Mittel", "Hoch"]);
  expect(root.textContent).toContain("Codex nennt gerade keine Modelle.");
  expect(root.textContent).toContain("API-Guthaben");
});

it.each(["off", "subscription"] as const)("offers no model before the sign-in (%s)", (mode) => {
  expect(render(mode, "signedOut").root.querySelector("select")).toBeNull();
});

it("shows which instructions are the writer's own and offers a way back only for those", () => {
  const { root, instructions } = render("subscription", "signedIn", { own: "check" });
  const row = (name: string): HTMLElement => root.querySelector<HTMLElement>(`[data-focus="instruction-${name}"]`)!.closest(".settings-row")!;
  const buttons = (name: string): HTMLButtonElement[] => [...row(name).querySelectorAll("button")];
  expect(row("improve").textContent).toBe("Stelle verbessernEingebautBearbeiten");
  expect(row("check").textContent).toBe("Fakten prüfenEigene FassungZurücksetzenBearbeiten");
  buttons("improve")[0].click();
  expect(instructions.open).toHaveBeenCalledWith("improve");
  buttons("check")[0].click();
  expect(instructions.reset).toHaveBeenCalledWith("check");
});

it("shows below the instructions that one of them could not be opened", () => {
  const { root } = render("subscription", "signedIn", { instructionProblem: "Sie lässt sich nicht öffnen." });
  const groups = [...root.querySelectorAll(".settings-group")].map(({ textContent }) => textContent ?? "");
  expect(groups.find((text) => text.startsWith("Anweisungen"))).toContain("Das hat nicht geklapptSie lässt sich nicht öffnen.");
});

it("tells what each command sends, but shows no instructions while the AI is off", () => {
  const { textContent } = render("off", "unknown").root;
  for (const { title } of Object.values(INSTRUCTIONS)) expect(textContent).toContain(title);
  expect(textContent).not.toContain("Anweisungen");
});

it("leaves the model to Codex again when the access changes", () => {
  const { root, update } = render("subscription", "signedIn", {
    failed: true,
    saved: { assistantModel: "gpt-plan", assistantEffort: "max" },
  });
  const choose = (access: string): void => root.querySelector<HTMLElement>(`[data-focus="assistant:${access}"]`)!.click();
  choose("subscription");
  expect(update).not.toHaveBeenCalled();
  choose("api");
  expect(update).toHaveBeenCalledExactlyOnceWith({ assistant: "api", assistantModel: "", assistantEffort: "" });
});
