import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime } from "../runtime";

/** Who pays for the answers: the ChatGPT plan or an OpenAI API key. */
export type Access = "subscription" | "api";

export type AccountState = "missing" | "signedOut" | "signedIn";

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

export type Failure = {
  kind: "missing" | "signedOut" | "rejected" | "cancelled" | "timedOut" | "other";
  message?: string;
};

/** The native side of the assistant. Every rejection is a `Failure`. */
export type AssistantPort = {
  ask: (access: Access, request: AssistantRequest) => Promise<AssistantAnswer>;
  cancel: () => void;
  account: (access: Access) => Promise<AccountState>;
  signIn: (access: Access, key?: string) => Promise<void>;
  signOut: (access: Access) => Promise<void>;
  readStyle: () => Promise<string>;
  /** Replaces the profile; rejects if it is no longer the one that was `expected`. */
  writeStyle: (text: string, expected: string) => Promise<void>;
  openStyle: () => Promise<void>;
};

const tauriPort: AssistantPort = {
  ask: (access, request) => invoke("assistant_ask", { access, request }),
  cancel: () => void invoke("assistant_cancel"),
  account: (access) => invoke("assistant_account", { access }),
  signIn: (access, key) => invoke("assistant_sign_in", { access, key: key ?? null }),
  signOut: (access) => invoke("assistant_sign_out", { access }),
  readStyle: () => invoke("read_style"),
  writeStyle: (text, expected) => invoke("write_style", { text, expected }),
  openStyle: () => invoke("open_style"),
};

const unavailable = (): Promise<never> => Promise.reject({ kind: "missing" } satisfies Failure);

const browserPort: AssistantPort = {
  ask: unavailable,
  cancel: () => undefined,
  account: async () => "missing",
  signIn: unavailable,
  signOut: unavailable,
  readStyle: async () => "",
  writeStyle: async () => undefined,
  openStyle: async () => undefined,
};

export function createAssistantPort(): AssistantPort {
  return isTauriRuntime() ? tauriPort : browserPort;
}

const FAILURE_TEXTS = {
  missing: "Codex ist auf diesem Rechner nicht installiert.",
  signedOut: "Codex ist noch nicht angemeldet.",
  rejected: "OpenAI hat die Anmeldung abgelehnt. Prüfe den Schlüssel oder melde dich neu an.",
  cancelled: "Abgebrochen.",
  timedOut: "Codex hat nach fünf Minuten noch nicht geantwortet.",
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
