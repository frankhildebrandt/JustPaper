import type { AssistantAccount } from "./account";
import type { AssistantPort, Effort, Model } from "./assistantPort";
import type { AppSettings, SettingsBinding } from "../settings";

/** What nearly every model knows, for as long as Codex picks the model. */
const USUAL_EFFORTS: readonly Effort[] = ["low", "medium", "high"];

type ModelChoice = Pick<AppSettings, "assistantModel" | "assistantEffort">;

export type ModelCatalog = {
  /** The models for the chosen access; undefined until Codex named them. */
  models: () => readonly Model[] | undefined;
  /** Whether Codex was asked and could not tell. */
  failed: () => boolean;
  load: () => Promise<void>;
};

/**
 * Asks Codex which models the chosen access may use. A model or effort that is
 * gone from the list gives way to the automatic one. A change of the access or
 * its account forgets the list and any answer still on its way.
 */
export function bindModels(
  port: Pick<AssistantPort, "models">,
  settings: Pick<SettingsBinding, "get" | "update" | "onChange">,
  account: Pick<AssistantAccount, "status" | "onChange">,
  onChange: () => void,
): ModelCatalog {
  let access = settings.get().assistant;
  let loaded: { models?: Model[] } | undefined;
  let loading: Promise<Model[] | undefined> | undefined;

  const forget = (): void => {
    loaded = undefined;
    loading = undefined;
  };
  settings.onChange((next) => {
    if (next.assistant !== access) {
      access = next.assistant;
      forget();
    }
  });
  account.onChange(() => {
    if (account.status() !== "signedIn") forget();
  });

  const adopt = (models: readonly Model[]): void => {
    const { assistantModel, assistantEffort } = settings.get();
    const fitting = fittingChoice(models, { assistantModel, assistantEffort });
    if (fitting.assistantModel !== assistantModel || fitting.assistantEffort !== assistantEffort) {
      settings.update(fitting);
    }
  };

  return {
    models: () => loaded?.models,
    failed: () => loaded !== undefined && loaded.models === undefined,
    load: async () => {
      if (access === "off" || loading !== undefined || account.status() !== "signedIn") {
        return;
      }
      const asked = port.models(access).catch(() => undefined);
      loading = asked;
      const models = await asked;
      if (loading !== asked) {
        return;
      }
      loading = undefined;
      loaded = { models };
      if (models !== undefined) adopt(models);
      onChange();
    },
  };
}

/** The efforts that go with the model called `name`, or with an automatic one. */
export function effortsOf(models: readonly Model[], name: string): readonly Effort[] {
  return models.find((model) => model.name === name)?.efforts ?? USUAL_EFFORTS;
}

/** Turns whatever `models` do not know into the automatic choice. */
export function fittingChoice(models: readonly Model[], { assistantModel, assistantEffort }: ModelChoice): ModelChoice {
  const model = models.some(({ name }) => name === assistantModel) ? assistantModel : "";
  const isKnown = assistantEffort !== "" && effortsOf(models, model).includes(assistantEffort);
  return { assistantModel: model, assistantEffort: isKnown ? assistantEffort : "" };
}
