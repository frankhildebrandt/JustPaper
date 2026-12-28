import { expect, it, vi } from "vitest";
import { bindInstructions, instructionFor, INSTRUCTION_NAMES, INSTRUCTIONS } from "./instructions";

const { title, builtIn } = INSTRUCTIONS.improve;

/** Keeps the writer's own instructions by the title of their command. */
function shelf(files: Record<string, string>) {
  const onChange = vi.fn();
  const port = {
    readInstruction: async (name: string) => files[name] ?? "",
    openInstruction: vi.fn(async () => undefined),
    resetInstruction: vi.fn(async (name: string) => void (files[name] = "")),
    confirmReset: vi.fn(async () => true),
  };
  return { port, onChange, instructions: bindInstructions(port, onChange) };
}

it.each([
  ["missing", {}],
  ["blank", { [title]: " \n\n" }],
  ["unchanged, with Windows line endings", { [title]: `${builtIn.replaceAll("\n", "\r\n")}\r\n` }],
])("uses the built-in instruction when the file is %s", async (_state, files) => {
  const { port, instructions, onChange } = shelf(files);
  expect(await instructionFor("improve", port)).toBe(builtIn);
  await instructions.load();
  expect(instructions.isOwn("improve")).toBe(false);
  expect(onChange).not.toHaveBeenCalled();
});

it("uses the writer's own instruction up to a length and says when it is too long", async () => {
  const { port } = shelf({ [title]: "Nur knapper.\n", "Fakten prüfen": "a".repeat(6_000), "Stil lernen": "a".repeat(6_001) });
  expect(await instructionFor("improve", port)).toBe("Nur knapper.");
  expect(await instructionFor("check", port)).toHaveLength(6_000);
  await expect(instructionFor("learn", port)).rejects.toThrow("Deine Anweisung „Stil lernen“ hat 6.001 Zeichen, höchstens 6.000");
});

it("empties the writer's own instruction only after a yes", async () => {
  const { port, instructions, onChange } = shelf({ [title]: "Nur knapper." });
  await instructions.load();
  expect(INSTRUCTION_NAMES.filter(instructions.isOwn)).toEqual(["improve"]);
  port.confirmReset.mockResolvedValueOnce(false);
  await instructions.reset("improve");
  expect(port.resetInstruction).not.toHaveBeenCalled();
  await instructions.reset("improve");
  expect(port.resetInstruction).toHaveBeenCalledWith(title);
  expect(instructions.isOwn("improve")).toBe(false);
  expect(onChange).toHaveBeenCalledTimes(2);
});

it("lets the writer reset an instruction that cannot be read", async () => {
  const { port, onChange } = shelf({});
  const broken = bindInstructions({ ...port, readInstruction: () => Promise.reject("invalid UTF-8") }, onChange);
  await broken.load();
  expect(broken.isOwn("learn")).toBe(true);
});

it("says which instruction a command cannot read", async () => {
  const { port } = shelf({});
  const readInstruction = () => Promise.reject("invalid UTF-8");
  await expect(instructionFor("learn", { ...port, readInstruction })).rejects.toThrow("Deine Anweisung „Stil lernen“ lässt sich nicht lesen.");
});

it("says that opening or resetting failed until it works again", async () => {
  const { port, instructions, onChange } = shelf({});
  port.openInstruction.mockRejectedValueOnce("denied");
  await instructions.open("improve");
  expect(instructions.problem()).toContain("„Stelle verbessern“ lässt sich nicht öffnen.");
  expect(onChange).toHaveBeenCalledOnce();
  port.resetInstruction.mockRejectedValueOnce("denied");
  await instructions.reset("learn");
  expect(instructions.problem()).toContain("„Stil lernen“ lässt sich nicht zurücksetzen.");
  await instructions.open("improve");
  expect(instructions.problem()).toBeUndefined();
  expect(onChange).toHaveBeenCalledTimes(3);
});

it("opens an instruction with the built-in text to start from", async () => {
  const { port, instructions } = shelf({});
  await instructions.open("improve");
  expect(port.openInstruction).toHaveBeenCalledWith(title, builtIn);
});

it("counts only the latest look at the instructions", async () => {
  const { port, onChange } = shelf({});
  let answerFirst: (text: string) => void = () => undefined;
  const first = new Promise<string>((resolve) => (answerFirst = resolve));
  const readInstruction = vi.fn(async (_title: string) => "");
  INSTRUCTION_NAMES.forEach(() => readInstruction.mockReturnValueOnce(first));
  const instructions = bindInstructions({ ...port, readInstruction }, onChange);
  const outdated = instructions.load();
  await instructions.load();
  answerFirst("Nur knapper.");
  await outdated;
  expect(INSTRUCTION_NAMES.filter(instructions.isOwn)).toEqual([]);
  expect(onChange).not.toHaveBeenCalled();
});
