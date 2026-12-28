import { invoke } from "@tauri-apps/api/core";
import { askBeforeLoss } from "../askBeforeLoss";
import { isTauriRuntime } from "../runtime";

/** Who pays for the answers: the ChatGPT plan or an OpenAI API key. */
export type Access = "subscription" | "api";

export type AccountState = "missing" | "signedOut" | "signedIn";

/** How long the AI thinks before it answers. */
export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

export type Model = { name: string; title: string; efforts: Effort[] };

/** What the user chose; null leaves it to Codex. */
export type Choice = { model: string | null; effort: Effort | null };

export type AssistantRequest = {
  prompt: string;
  /** JSON schema that the answer follows. */
  schema: object;
  /** Whether the answer may use a web search. */
  web: boolean;
};

export type AssistantAnswer = {
  text: string;
  /** The addresses that the web search really returned. */
  found: string[];
};

type Failure = {
  kind: "missing" | "signedOut" | "rejected" | "model" | "cancelled" | "timedOut" | "other";
  message?: string;
};

/**
 * The native side of the assistant. What asks Codex rejects with a `Failure`,
 * what reads or writes a document with a plain text; `asFailure` takes both.
 */
export type AssistantPort = {
  ask: (access: Access, request: AssistantRequest, choice: Choice) => Promise<AssistantAnswer>;
  cancel: () => void;
  account: (access: Access) => Promise<AccountState>;
  /** The models that Codex offers; rejects if it cannot tell. */
  models: (access: Access) => Promise<Model[]>;
  signIn: (access: Access, key?: string) => Promise<void>;
  signOut: (access: Access) => Promise<void>;
  readStyle: () => Promise<string>;
  /** Replaces the profile; rejects if it is no longer the one that was `expected`. */
  writeStyle: (text: string, expected: string) => Promise<void>;
  openStyle: () => Promise<void>;
  /** The writer's own instruction for the command called `title`; empty if there is none. */
  readInstruction: (title: string) => Promise<string>;
  /** Shows the instruction as a document, at first with the `builtIn` text. */
  openInstruction: (title: string, builtIn: string) => Promise<void>;
  /** Empties the writer's own instruction, so the built-in one applies again. */
  resetInstruction: (title: string) => Promise<void>;
  /** Asks the writer whether their own instruction may be deleted. */
  confirmReset: (title: string) => Promise<boolean>;
};

const tauriPort: AssistantPort = {
  ask: (access, request, choice) => invoke("assistant_ask", { access, request, choice }),
  cancel: () => void invoke("assistant_cancel"),
  account: (access) => invoke("assistant_account", { access }),
  models: (access) => invoke("assistant_models", { access }),
  signIn: (access, key) => invoke("assistant_sign_in", { access, key: key ?? null }),
  signOut: (access) => invoke("assistant_sign_out", { access }),
  readStyle: () => invoke("read_style"),
  writeStyle: (text, expected) => invoke("write_style", { text, expected }),
  openStyle: () => invoke("open_style"),
  readInstruction: (title) => invoke("read_instruction", { title }),
  openInstruction: (title, builtIn) => invoke("open_instruction", { title, builtIn }),
  resetInstruction: (title) => invoke("reset_instruction", { title }),
  confirmReset: async (title) => {
    const isReset = await askBeforeLoss(
      `Deine eigene Fassung von „${title}“ wird gelöscht. Danach gilt wieder die eingebaute.`,
      { label: "Behalten", value: false },
      { label: "Zurücksetzen", value: true },
    );
    return isReset === true;
  },
};

const unavailable = (): Promise<never> => Promise.reject({ kind: "missing" } satisfies Failure);

const browserPort: AssistantPort = {
  ask: unavailable,
  cancel: () => undefined,
  account: async () => "missing",
  models: unavailable,
  signIn: unavailable,
  signOut: unavailable,
  readStyle: async () => "",
  writeStyle: async () => undefined,
  openStyle: async () => undefined,
  readInstruction: async () => "",
  openInstruction: async () => undefined,
  resetInstruction: async () => undefined,
  confirmReset: async () => false,
};

export function createAssistantPort(): AssistantPort {
  return isTauriRuntime() ? tauriPort : browserPort;
}

const FAILURE_TEXTS = {
  missing: "Codex ist auf diesem Rechner nicht installiert.",
  signedOut: "Codex ist noch nicht angemeldet.",
  rejected: "OpenAI hat die Anmeldung abgelehnt. Prüfe den Schlüssel oder melde dich neu an.",
  model: "OpenAI lehnt das Modell oder den Denkaufwand ab. Wähle in den Einstellungen etwas anderes. Manchmal hilft auch ein Update von Codex.",
  cancelled: "Abgebrochen.",
  timedOut: "Codex hat nach zehn Minuten noch nicht geantwortet.",
};

/** Words a rejection of the port, or any other error, for the user. */
export function failureText(error: unknown): string {
  const { kind, message } = asFailure(error);
  return kind === "other" ? message || "Unbekannter Fehler." : FAILURE_TEXTS[kind];
}

export function asFailure(error: unknown): Failure {
  if (error && typeof error === "object" && "kind" in error) {
    return error as Failure;
  }
  return { kind: "other", message: error instanceof Error ? error.message : String(error) };
}
