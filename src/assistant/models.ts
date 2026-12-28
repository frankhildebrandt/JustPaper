import type { AssistantAccount } from "./account";
import type { Access, AssistantPort, Effort, Model } from "./assistantPort";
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
 * gone from the list gives way to the automatic one.
 */
export function bindModels(
  port: Pick<AssistantPort, "models">,
  settings: Pick<SettingsBinding, "get" | "update">,
  account: Pick<AssistantAccount, "status">,
  onChange: () => void,
): ModelCatalog {
  let loaded: { access: Access; models?: Model[] } | undefined;
  let loading: Access | undefined;

  const current = () => (loaded?.access === settings.get().assistant ? loaded : undefined);

  const adopt = (models: readonly Model[]): void => {
    const { assistantModel, assistantEffort } = settings.get();
    const fitting = fittingChoice(models, { assistantModel, assistantEffort });
    if (fitting.assistantModel !== assistantModel || fitting.assistantEffort !== assistantEffort) {
      settings.update(fitting);
    }
  };

  return {
    models: () => current()?.models,
    failed: () => current() !== undefined && current()?.models === undefined,
    load: async () => {
      const access = settings.get().assistant;
      if (access === "off" || access === loading || account.status() !== "signedIn") {
        return;
      }
      loading = access;
      const models = await port.models(access).catch(() => undefined);
      loading = undefined;
      if (access !== settings.get().assistant) {
        return;
      }
      loaded = { access, models };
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
