import type { Choice } from "../menu/spec";

type ChoiceOption = {
  value: string;
  text: string;
  /** CSS color shown as a swatch instead of the text. */
  swatch?: string;
};

export type ChoiceField = {
  kind: "choice";
  id: string;
  label: string;
  options: ChoiceOption[];
  current: string;
  select: (value: string) => void;
};

/** A choice with too many options, or too long ones, to show all at once. */
export type SelectField = Omit<ChoiceField, "kind"> & { kind: "select"; hint?: string };

export type ToggleField = {
  kind: "toggle";
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  set: (checked: boolean) => void;
};

export type InfoField = {
  kind: "info";
  id: string;
  label: string;
  hint?: string;
  text?: string;
};

export type ActionField = {
  kind: "action";
  id: string;
  label: string;
  hint?: string;
  buttonText: string;
  disabled?: boolean;
  run: () => void;
  /** A second button, in front of the first one. */
  other?: { buttonText: string; run: () => void };
};

/** A value that is handed over once and never shown again. */
export type SecretField = {
  kind: "secret";
  id: string;
  label: string;
  hint?: string;
  buttonText: string;
  submit: (value: string) => void;
};

export type SettingsField = ChoiceField | SelectField | ToggleField | InfoField | ActionField | SecretField;

export type SettingsGroup = {
  title?: string;
  fields: SettingsField[];
};

export type SettingsSection = {
  id: string;
  title: string;
  groups: SettingsGroup[];
};

/**
 * Builds a segmented choice from menu choices, so menu and settings page
 * share labels. `swatch` turns an option into a color dot.
 */
export function choiceField<T extends string | number>(
  id: string,
  label: string,
  choices: readonly Choice<T>[],
  current: T,
  select: (value: T) => void,
  swatch?: (value: T) => string,
): ChoiceField {
  return {
    kind: "choice",
    id,
    label,
    options: choices.map((choice) => ({
      value: String(choice.value),
      text: choice.text,
      ...(swatch ? { swatch: swatch(choice.value) } : {}),
    })),
    current: String(current),
    select: (value) => {
      const picked = choices.find((choice) => String(choice.value) === value);
      if (picked !== undefined) {
        select(picked.value);
      }
    },
  };
}
