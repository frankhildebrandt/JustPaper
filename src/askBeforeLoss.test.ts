import { message, type MessageDialogOptions, type MessageDialogResult } from "@tauri-apps/plugin-dialog";
import { beforeEach, expect, it, vi } from "vitest";
import { createAssistantPort } from "./assistant/assistantPort";
import { createTauriPorts } from "./document/tauriPorts";

vi.mock("@tauri-apps/plugin-dialog", () => ({ message: vi.fn(), open: vi.fn(), save: vi.fn() }));
vi.mock("./runtime", () => ({ isTauriRuntime: () => true }));
vi.stubGlobal("localStorage", {});

const { dialogs } = createTauriPorts();
const { confirmReset } = createAssistantPort();

/** On Windows and Linux, Escape comes back as the label of the last button. */
const QUESTIONS = [
  { ask: () => dialogs.askSaveChanges(), returnKey: "save", risky: "discard", escape: "cancel" },
  { ask: () => dialogs.askSaveMissing("a.md"), returnKey: "save", risky: "discard", escape: "cancel" },
  { ask: () => dialogs.askReloadExternalChange("a.md"), returnKey: "keep", risky: "reload", escape: "cancel" },
  { ask: () => confirmReset("Stelle verbessern"), returnKey: false, risky: true, escape: false },
];

/** Answers with the label of the button at `index`, as the dialog does. */
function press(index: number): void {
  vi.mocked(message).mockImplementationOnce(async (_text, options) => {
    const { buttons = {} } = options as MessageDialogOptions;
    return Object.values(buttons).at(index) as MessageDialogResult;
  });
}

beforeEach(() => void vi.mocked(message).mockReset());

it.each(QUESTIONS)("loses text neither on Return nor on Escape", async ({ ask, returnKey, risky, escape }) => {
  press(0);
  expect(await ask()).toBe(returnKey);
  press(1);
  expect(await ask()).toBe(risky);
  press(-1);
  expect(await ask()).toBe(escape);
  vi.mocked(message).mockResolvedValueOnce("Cancel");
  expect(await ask()).toBe(escape);
});
