import type { AssistantAccount } from "../assistant/account";
import { INSTRUCTION_NAMES, INSTRUCTIONS, type InstructionShelf } from "../assistant/instructions";
import { effortsOf, fittingChoice, type ModelCatalog } from "../assistant/models";
import { isMac } from "../runtime";
import type { SettingsBinding } from "../settings";
import { ASSISTANT_CHOICES, EFFORT_CHOICES } from "../settingsChoices";
import { choiceField, type SettingsField, type SettingsGroup, type SettingsSection } from "./fields";

export const ASSISTANT_SECTION = "assistant";

type AssistantSectionDeps = {
  settings: Pick<SettingsBinding, "get" | "update">;
  account: AssistantAccount;
  catalog: Pick<ModelCatalog, "models" | "failed">;
  instructions: Pick<InstructionShelf, "isOwn" | "problem" | "open" | "reset">;
  /** Why the style profile could not be opened, worded for the user. */
  styleProblem?: string;
  openStyle: () => void;
};

/**
 * Describes the AI section: who pays for the answers, the sign-in for it, the
 * model, the style profile that the assistant learns, and its instructions.
 * Another access starts with the automatic model, as it may not offer the chosen
 * one.
 */
export function assistantSection(deps: AssistantSectionDeps): SettingsSection {
  const { settings, account } = deps;
  const { assistant } = settings.get();
  return {
    id: ASSISTANT_SECTION,
    title: "KI",
    groups: [
      {
        fields: [
          choiceField("assistant", "Zugang", ASSISTANT_CHOICES, assistant, (next) => {
            if (next !== assistant) settings.update({ assistant: next, assistantModel: "", assistantEffort: "" });
          }),
          ...(assistant === "off" ? [] : accountFields(assistant === "api", account)),
          ...(assistant !== "off" && account.status() === "signedIn" ? modelFields(deps, assistant === "api") : []),
          ...problemFields("assistant-problem", account.problem()),
          {
            kind: "info",
            id: "assistant-privacy",
            label: "Was gesendet wird",
            hint: "Nur auf deine Anfrage sendet JustPaper Text an OpenAI. Beim Lernen ist das deine Auswahl oder, wenn nichts markiert ist, der ganze Text. Bei einer Fortsetzung ist es der Text rund um den Cursor oder das Ende der Auswahl: höchstens 6.000 Zeichen davor und 1.000 dahinter. Sonst ist es die Auswahl oder der aktuelle Absatz. Beim Reimen kommen dein Thema und deine Vorgaben dazu; auf einer leeren Zeile geht es um den Absatz davor. Dein Stilprofil wird beim Verbessern, Fortsetzen, Reimen und Lernen mitgesendet, die Anweisung zum Befehl immer.",
          },
        ],
      },
      {
        title: "Dein Stil",
        fields: [
          {
            kind: "action",
            id: "assistant-style",
            label: "Stilprofil",
            hint: "Was die KI über dein Schreiben gelernt hat. Du kannst alles ändern oder löschen.",
            buttonText: "Öffnen",
            run: deps.openStyle,
          },
          ...problemFields("style-problem", deps.styleProblem),
        ],
      },
      ...(assistant === "off" ? [] : [instructionGroup(deps.instructions)]),
    ],
  };
}

/** Offers what Codex names. Without its list, only the current choice and the automatic one are left. */
function modelFields({ settings, catalog }: AssistantSectionDeps, withKey: boolean): SettingsField[] {
  const { assistantModel, assistantEffort } = settings.get();
  const models = catalog.models() ?? (assistantModel === "" ? [] : [{ name: assistantModel, title: assistantModel, efforts: [] }]);
  const efforts = effortsOf(models, assistantModel);
  const modelChoices = [
    { value: "", id: "model-auto", text: "Automatisch" },
    ...models.map(({ name, title }) => ({ value: name, id: name, text: title })),
  ];
  const effortChoices = EFFORT_CHOICES.filter(({ value }) => value === "" || value === assistantEffort || efforts.includes(value));
  return [
    {
      ...choiceField("assistant-model", "Modell", modelChoices, assistantModel, (next) =>
        settings.update(fittingChoice(models, { assistantModel: next, assistantEffort })),
      ),
      kind: "select",
      hint: catalog.failed() ? "Codex nennt gerade keine Modelle. Oft hilft ein Update von Codex." : undefined,
    },
    {
      ...choiceField("assistant-effort", "Denkaufwand", effortChoices, assistantEffort, (next) =>
        settings.update({ assistantEffort: next }),
      ),
      kind: "select",
      hint: `Gründlicher dauert länger und verbraucht mehr von deinem ${withKey ? "API-Guthaben" : "Abo"}.`,
    },
  ];
}

function problemFields(id: string, problem: string | undefined): SettingsField[] {
  return problem === undefined ? [] : [{ kind: "info", id, label: "Das hat nicht geklappt", hint: problem }];
}

/** One row for each command, whose text opens as an ordinary document. */
function instructionGroup({ isOwn, problem, open, reset }: AssistantSectionDeps["instructions"]): SettingsGroup {
  return {
    title: "Anweisungen",
    fields: [
      ...INSTRUCTION_NAMES.map((name): SettingsField => ({
        kind: "action",
        id: `instruction-${name}`,
        label: INSTRUCTIONS[name].title,
        hint: isOwn(name) ? "Eigene Fassung" : "Eingebaut",
        buttonText: "Bearbeiten",
        run: () => void open(name),
        other: isOwn(name) ? { buttonText: "Zurücksetzen", run: () => void reset(name) } : undefined,
      })),
      ...problemFields("instruction-problem", problem()),
      {
        kind: "info",
        id: "instruction-own",
        label: "Eigene Fassungen",
        hint: "Sie werden mit der Anfrage an OpenAI gesendet und bekommen keine Verbesserungen aus neuen Versionen von JustPaper mehr. Was JustPaper zum Lesen der Antworten und zum Prüfen der Quellen braucht, bleibt immer gleich.",
      },
    ],
  };
}

/** Homebrew is at home on macOS only. */
function installHint(): string {
  return isMac()
    ? "Im Terminal: brew install codex"
    : "Installiere die Codex CLI, wie OpenAI es für dein System beschreibt.";
}

/** Returns the row that gets the user from the current state to a signed-in one. */
function accountFields(withKey: boolean, account: AssistantAccount): SettingsField[] {
  const base = { kind: "action", id: "assistant-account" } as const;
  switch (account.status()) {
    case "unknown":
      return [{ ...base, label: "Codex", buttonText: "Prüfen", run: () => void account.refresh() }];
    case "missing":
      return [
        {
          ...base,
          label: "Codex fehlt noch",
          hint: installHint(),
          buttonText: "Erneut prüfen",
          run: () => void account.refresh(),
        },
      ];
    case "signingIn":
      return [{ ...base, label: "Anmeldung läuft …", buttonText: "Abbrechen", run: account.cancelSignIn }];
    case "signedIn":
      return [
        {
          ...base,
          label: withKey ? "API-Schlüssel hinterlegt" : "Mit ChatGPT angemeldet",
          buttonText: withKey ? "Entfernen" : "Abmelden",
          run: () => void account.signOut(),
        },
      ];
    case "signedOut":
      return withKey
        ? [
            {
              kind: "secret",
              id: "assistant-key",
              label: "API-Schlüssel",
              hint: "Codex bewahrt ihn auf, wenn möglich im Schlüsselbund. OpenAI rechnet jede Anfrage ab.",
              buttonText: "Speichern",
              submit: (key) => void account.signIn(key),
            },
          ]
        : [
            {
              ...base,
              label: "Noch nicht angemeldet",
              hint: "Die Anfragen zählen zu deinem ChatGPT-Abo.",
              buttonText: "Im Browser anmelden",
              run: () => void account.signIn(),
            },
          ];
  }
}
