import { toLf } from "../lineEndings";
import type { AssistantPort } from "./assistantPort";
import check from "./instructions/check.md?raw";
import continueText from "./instructions/continue.md?raw";
import improve from "./instructions/improve.md?raw";
import learn from "./instructions/learn.md?raw";
import rhyme from "./instructions/rhyme.md?raw";
import sources from "./instructions/sources.md?raw";

/** What each command asks for. The title also names the file of the writer's own version. */
export const INSTRUCTIONS = {
  improve: { title: "Stelle verbessern", builtIn: improve },
  continue: { title: "Fortsetzung vorschlagen", builtIn: continueText },
  rhyme: { title: "In Reime bringen", builtIn: rhyme },
  check: { title: "Fakten prüfen", builtIn: check },
  sources: { title: "Quellen suchen", builtIn: sources },
  learn: { title: "Stil lernen", builtIn: learn },
};

export type InstructionName = keyof typeof INSTRUCTIONS;

export const INSTRUCTION_NAMES = Object.keys(INSTRUCTIONS) as InstructionName[];

const MAX_INSTRUCTION = 6_000;

/** Returns the writer's own instruction, or the built-in one if there is none. */
export async function instructionFor(name: InstructionName, port: Pick<AssistantPort, "readInstruction">): Promise<string> {
  const { title, builtIn } = INSTRUCTIONS[name];
  const own = await ownInstruction(name, port);
  if (own.length > MAX_INSTRUCTION) {
    throw new Error(
      `Deine Anweisung „${title}“ hat ${own.length.toLocaleString("de-DE")} Zeichen, höchstens ${MAX_INSTRUCTION.toLocaleString("de-DE")} sind möglich. Kürze sie oder setze sie in den Einstellungen zurück.`,
    );
  }
  return own || builtIn;
}

/** Returns what the writer changed, or nothing if the built-in text applies. Rejects with a reason in German. */
async function ownInstruction(name: InstructionName, port: Pick<AssistantPort, "readInstruction">): Promise<string> {
  const { title, builtIn } = INSTRUCTIONS[name];
  const saved = await port.readInstruction(title).catch(() => {
    throw new Error(`Deine Anweisung „${title}“ lässt sich nicht lesen. Setze sie in den Einstellungen zurück oder prüfe die Datei.`);
  });
  const text = toLf(saved).trim();
  return text === builtIn.trim() ? "" : text;
}

export type InstructionShelf = {
  /** Whether the writer's own version applies, as of the last `load`. */
  isOwn: (name: InstructionName) => boolean;
  /** Why the last `open` or `reset` failed, worded for the user. */
  problem: () => string | undefined;
  load: () => Promise<void>;
  open: (name: InstructionName) => Promise<void>;
  /** Goes back to the built-in version, if the writer agrees to lose their own. */
  reset: (name: InstructionName) => Promise<void>;
};

/**
 * Follows which instructions the writer changed. One that cannot be read counts
 * as changed. Only the answer to the latest `load` counts.
 */
export function bindInstructions(
  port: Pick<AssistantPort, "readInstruction" | "openInstruction" | "resetInstruction" | "confirmReset">,
  onChange: () => void,
): InstructionShelf {
  let own: readonly InstructionName[] = [];
  let problem: string | undefined;
  let latest: Promise<boolean[]> | undefined;

  /** Runs `work` and keeps `failure` as the problem if it fails. */
  const attempt = async (work: () => Promise<void>, failure: string): Promise<void> => {
    const next = await work().then(() => undefined, () => failure);
    if (next !== problem) {
      problem = next;
      onChange();
    }
  };

  const load = async (): Promise<void> => {
    const asked = Promise.all(INSTRUCTION_NAMES.map((name) => ownInstruction(name, port).then(Boolean, () => true)));
    latest = asked;
    const changed = await asked;
    if (latest !== asked) {
      return;
    }
    const next = INSTRUCTION_NAMES.filter((_, index) => changed[index]);
    if (next.join() !== own.join()) {
      own = next;
      onChange();
    }
  };

  return {
    isOwn: (name) => own.includes(name),
    problem: () => problem,
    load,
    open: (name) => {
      const { title, builtIn } = INSTRUCTIONS[name];
      return attempt(() => port.openInstruction(title, builtIn), `Die Anweisung „${title}“ lässt sich nicht öffnen.`);
    },
    reset: (name) => {
      const { title } = INSTRUCTIONS[name];
      return attempt(async () => {
        if (await port.confirmReset(title)) {
          await port.resetInstruction(title);
          await load();
        }
      }, `Die Anweisung „${title}“ lässt sich nicht zurücksetzen.`);
    },
  };
}
